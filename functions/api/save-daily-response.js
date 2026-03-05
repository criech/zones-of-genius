import { getSessionUser, generateId, jsonResponse, errorResponse } from '../_shared/auth.js';
import { DAILY_QUESTIONS } from '../_shared/daily-questions.js';

export async function onRequestPost(context) {
  const { request, env } = context;

  const user = await getSessionUser(request, env);
  if (!user) return errorResponse('Unauthorized', 401);

  let body;
  try {
    body = await request.json();
  } catch {
    return errorResponse('Invalid JSON');
  }

  const { day_number, content } = body;

  if (!day_number || day_number < 1 || day_number > 14) {
    return errorResponse('day_number must be between 1 and 14');
  }
  if (!content || typeof content !== 'string' || !content.trim()) {
    return errorResponse('content is required');
  }

  const question = DAILY_QUESTIONS.find(q => q.day === day_number);
  if (!question) {
    return errorResponse('Invalid day_number');
  }

  const now = new Date().toISOString();
  const source = `daily_day_${day_number}`;
  const zone = question.zone;

  // Save response (upsert)
  const existing = await env.DB.prepare(
    'SELECT id FROM responses WHERE user_id = ? AND source = ?'
  ).bind(user.id, source).first();

  let responseId;
  if (existing) {
    responseId = existing.id;
    await env.DB.prepare(
      'UPDATE responses SET content = ?, zone = ?, updated_at = ? WHERE id = ?'
    ).bind(content.trim(), zone, now, responseId).run();
  } else {
    responseId = generateId();
    await env.DB.prepare(
      'INSERT INTO responses (id, user_id, zone, source, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).bind(responseId, user.id, zone, source, content.trim(), now, now).run();
  }

  // Upsert daily_progress
  await env.DB.prepare(
    `INSERT INTO daily_progress (user_id, day_number, question_id, started_at, responded_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (user_id, day_number)
     DO UPDATE SET responded_at = ?`
  ).bind(user.id, day_number, `day_${day_number}`, now, now, now).run();

  // Check if this is day 14 — flag for final summary
  const triggerFinalSummary = day_number === 14;

  // Generate a brief AI acknowledgment connecting to their reflection
  let acknowledgment = null;
  try {
    // Fetch a couple prior responses for context
    const priorResponses = await env.DB.prepare(
      "SELECT source, content FROM responses WHERE user_id = ? AND source LIKE 'daily_day_%' AND source != ? ORDER BY created_at DESC LIMIT 2"
    ).bind(user.id, source).all();

    const priorContext = priorResponses.results.length > 0
      ? `\n\nFor context, here are their recent prior reflections:\n${priorResponses.results.map(r => `[${r.source}]: ${r.content}`).join('\n')}`
      : '';

    const ackResponse = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': env.CLAUDE_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 200,
        system: 'You are a warm, insightful coach helping someone discover their Zone of Genius. Give a brief 1-2 sentence acknowledgment of their reflection. If prior reflections are provided, briefly connect a thread. Be specific to what they wrote, not generic. Do not use emojis.',
        messages: [
          {
            role: 'user',
            content: `Day ${day_number} question: "${question.question}"\n\nTheir response: "${content.trim()}"${priorContext}`,
          },
        ],
      }),
    });

    if (ackResponse.ok) {
      const ackData = await ackResponse.json();
      acknowledgment = ackData.content?.[0]?.text || null;
    }
  } catch (err) {
    // Acknowledgment is optional — don't fail the request
    console.error('Acknowledgment generation failed:', err);
  }

  return jsonResponse({
    id: responseId,
    day_number,
    zone,
    source,
    saved: true,
    acknowledgment,
    trigger_final_summary: triggerFinalSummary,
  });
}
