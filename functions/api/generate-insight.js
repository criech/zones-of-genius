import { getSessionUser, jsonResponse, errorResponse } from '../_shared/auth.js';

const SYSTEM_PROMPT = `You are a thoughtful coach helping someone understand themselves better through the Zones of Genius framework.

The user has already completed a Zones of Genius reflection — they've mapped their activities across four zones (Genius, Excellence, Competence, Incompetence) and received a summary. Now they're asking a follow-up question to go deeper.

You have access to all of their original reflections and their zones map. Use this context to give a specific, grounded answer — not generic advice. Reference their actual words and patterns where possible.

Write in second person ("you"). Be warm but direct. Keep your response focused and concise — aim for 2-4 paragraphs unless the question warrants more.`;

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

  const { prompt } = body;
  if (!prompt || !prompt.trim()) {
    return errorResponse('Please provide a question or prompt.');
  }

  // Fetch all user responses
  const responses = await env.DB.prepare(
    'SELECT zone, source, content FROM responses WHERE user_id = ? ORDER BY created_at'
  ).bind(user.id).all();

  if (!responses.results || responses.results.length === 0) {
    return errorResponse('No responses found. Complete some reflections first.', 404);
  }

  // Fetch latest summary for context
  const summary = await env.DB.prepare(
    'SELECT zones_map, narrative FROM summaries WHERE user_id = ? ORDER BY created_at DESC LIMIT 1'
  ).bind(user.id).first();

  // Format context
  const formattedResponses = responses.results.map(r => {
    const sourceLabel = r.source === 'deep_dive'
      ? `Deep Dive (${r.zone})`
      : `Daily Reflection (${r.source.replace('daily_day_', 'Day ')}, zone: ${r.zone})`;
    return `[${sourceLabel}]\n${r.content}`;
  }).join('\n\n---\n\n');

  let summaryContext = '';
  if (summary) {
    summaryContext = `\n\n=== ZONES MAP & SUMMARY ===\nZones Map: ${summary.zones_map}\n\nNarrative: ${summary.narrative}`;
  }

  // Call Claude API
  try {
    const apiResponse = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': env.CLAUDE_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 2048,
        system: SYSTEM_PROMPT,
        messages: [
          {
            role: 'user',
            content: `Here are my original reflections:\n\n${formattedResponses}${summaryContext}\n\n---\n\nMy question: ${prompt.trim()}`,
          },
        ],
      }),
    });

    if (!apiResponse.ok) {
      const err = await apiResponse.text();
      console.error('Claude API error:', err);
      return errorResponse('Failed to generate insight. Please try again.', 502);
    }

    const claudeResponse = await apiResponse.json();
    const text = claudeResponse.content?.[0]?.text || '';

    return jsonResponse({ insight: text });

  } catch (err) {
    console.error('Claude API request failed:', err);
    return errorResponse('Failed to reach Claude API.', 502);
  }
}
