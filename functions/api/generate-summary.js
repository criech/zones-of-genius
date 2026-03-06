import { getSessionUser, generateId, jsonResponse, errorResponse } from '../_shared/auth.js';

const SYSTEM_PROMPT = `You are an expert in the Zones of Genius framework from Gay Hendricks' book "The Big Leap."

The framework identifies four zones of functioning:

1. **Zone of Incompetence** — Activities you're not good at. Others can do them far better. Doing these drains you and wastes your time.

2. **Zone of Competence** — Activities you can do adequately, but others can do them just as well. These are functional but undifferentiated — they don't leverage what makes you unique.

3. **Zone of Excellence** — Activities you do extremely well. You're often recognized and rewarded for these. But they can become a trap: external validation keeps you here even when the work no longer energizes you. This is the most dangerous zone because it feels successful but isn't where your deepest fulfillment lives.

4. **Zone of Genius** — Activities that draw on your unique combination of talents, produce a state of flow, feel effortless yet impactful, and energize rather than drain you. This is where your highest contribution and deepest satisfaction intersect. The goal is to spend as much time here as possible.

A user has been reflecting on their activities and energy patterns. Your job is to analyze their responses and produce a structured assessment.

You MUST return valid JSON with exactly this structure:
{
  "genius_statement": "A single compelling sentence that captures the person's genius — something they'd read and say 'YES, that's me!!' Start with 'You are...' or 'You...' — make it specific, warm, and resonant.",
  "zones_map": {
    "genius": ["activity or pattern 1", "activity or pattern 2", ...],
    "excellence": ["activity or pattern 1", ...],
    "competence": ["activity or pattern 1", ...],
    "incompetence": ["activity or pattern 1", ...]
  },
  "narrative": "A multi-paragraph narrative..."
}

For the zones_map: extract specific activities, tasks, and patterns from the user's responses and sort them into the four zones. Be specific — use the user's own language where possible.

For the narrative, include:
- **Patterns noticed**: What themes emerge across their responses?
- **Genius Zone statement**: A 1-2 sentence distillation of their unique genius — what they do uniquely well that also energizes them. Frame it as: "Your genius lives at the intersection of [X] and [Y]..." or "You come most alive when..."
- **Key insights**: Specific observations about their zone distribution, potential traps (especially Excellence zone traps), and energy patterns.
- **Suggestions**: Concrete ideas for spending more time in their Genius zone and less in Competence/Incompetence.

Write in second person ("you"). Be warm but direct. Ground observations in their specific responses — don't be generic.`;

const FINAL_ADDENDUM = `

Additional context for this final summary: The user completed a 14-day daily reflection journey in addition to their initial deep-dive responses. Some notes on the daily responses:
- Days 9, 10, and 12 have open-ended responses about energy patterns. You should categorize the specific activities they mention into the appropriate zones.
- Day 13 asks about identities or roles to leave behind — use this to inform your suggestions section and note what they're ready to shed.
- Day 14 is a synthesis reflection — pay attention to what surprised them and what kept recurring, as these are strong signals of their Genius zone.

Give extra weight to patterns that appeared in BOTH the deep-dive and daily reflections, as consistency across contexts is a strong signal.`;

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

  const { type } = body;
  if (!type || !['intermediate', 'final'].includes(type)) {
    return errorResponse('type must be "intermediate" or "final"');
  }

  // Fetch responses based on summary type
  let responses;
  if (type === 'intermediate') {
    responses = await env.DB.prepare(
      "SELECT zone, source, content FROM responses WHERE user_id = ? AND source = 'deep_dive' ORDER BY created_at"
    ).bind(user.id).all();
  } else {
    responses = await env.DB.prepare(
      'SELECT zone, source, content FROM responses WHERE user_id = ? ORDER BY created_at'
    ).bind(user.id).all();
  }

  if (!responses.results || responses.results.length === 0) {
    return errorResponse('No responses found. Complete some reflections first.', 404);
  }

  // Format responses for Claude
  const formattedResponses = responses.results.map(r => {
    const sourceLabel = r.source === 'deep_dive'
      ? `Deep Dive (${r.zone})`
      : `Daily Reflection (${r.source.replace('daily_day_', 'Day ')}, zone target: ${r.zone})`;
    return `[${sourceLabel}]\n${r.content}`;
  }).join('\n\n---\n\n');

  const systemPrompt = type === 'final'
    ? SYSTEM_PROMPT + FINAL_ADDENDUM
    : SYSTEM_PROMPT;

  // Call Claude API
  let claudeResponse;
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
        max_tokens: 4096,
        system: systemPrompt,
        messages: [
          {
            role: 'user',
            content: `Here are my reflections on my activities and energy patterns. Please analyze them and return your assessment as JSON.\n\n${formattedResponses}`,
          },
        ],
      }),
    });

    if (!apiResponse.ok) {
      const err = await apiResponse.text();
      console.error('Claude API error:', err);
      return errorResponse('Failed to generate summary. Please try again.', 502);
    }

    claudeResponse = await apiResponse.json();
  } catch (err) {
    console.error('Claude API request failed:', err);
    return errorResponse('Failed to reach Claude API.', 502);
  }

  // Extract the text content
  const rawText = claudeResponse.content?.[0]?.text || '';

  // Parse JSON from response (handle markdown code fences)
  let parsed;
  try {
    const jsonStr = rawText.replace(/^```json\s*\n?/, '').replace(/\n?```\s*$/, '');
    parsed = JSON.parse(jsonStr);
  } catch {
    // Try to extract JSON from the response
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        parsed = JSON.parse(jsonMatch[0]);
      } catch {
        console.error('Failed to parse Claude response as JSON:', rawText.substring(0, 500));
        return errorResponse('Failed to parse summary. Please try again.', 502);
      }
    } else {
      console.error('No JSON found in Claude response:', rawText.substring(0, 500));
      return errorResponse('Failed to parse summary. Please try again.', 502);
    }
  }

  const { zones_map, narrative, genius_statement } = parsed;

  if (!zones_map || !narrative) {
    return errorResponse('Summary generation returned incomplete data. Please try again.', 502);
  }

  // Store genius_statement inside zones_map JSON to avoid schema changes
  const zonesMapWithStatement = { ...zones_map };
  if (genius_statement) {
    zonesMapWithStatement.genius_statement = genius_statement;
  }

  // Save to D1
  const summaryId = generateId();
  const now = new Date().toISOString();

  await env.DB.prepare(
    'INSERT INTO summaries (id, user_id, type, zones_map, narrative, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).bind(summaryId, user.id, type, JSON.stringify(zonesMapWithStatement), narrative, now).run();

  return jsonResponse({
    id: summaryId,
    type,
    zones_map: zonesMapWithStatement,
    narrative,
    created_at: now,
  });
}
