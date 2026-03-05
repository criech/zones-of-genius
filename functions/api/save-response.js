import { getSessionUser, generateId, jsonResponse, errorResponse } from '../_shared/auth.js';

const VALID_ZONES = ['genius', 'excellence', 'competence', 'incompetence'];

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

  const { zone, source, content } = body;

  if (!zone || !VALID_ZONES.includes(zone)) {
    return errorResponse(`zone must be one of: ${VALID_ZONES.join(', ')}`);
  }
  if (!source || (!/^deep_dive$/.test(source) && !/^daily_day_\d+$/.test(source))) {
    return errorResponse('source must be "deep_dive" or "daily_day_N"');
  }
  if (!content || typeof content !== 'string' || !content.trim()) {
    return errorResponse('content is required');
  }

  const now = new Date().toISOString();

  // Check for existing response (upsert)
  const existing = await env.DB.prepare(
    'SELECT id FROM responses WHERE user_id = ? AND zone = ? AND source = ?'
  ).bind(user.id, zone, source).first();

  let responseId;
  if (existing) {
    responseId = existing.id;
    await env.DB.prepare(
      'UPDATE responses SET content = ?, updated_at = ? WHERE id = ?'
    ).bind(content.trim(), now, responseId).run();
  } else {
    responseId = generateId();
    await env.DB.prepare(
      'INSERT INTO responses (id, user_id, zone, source, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).bind(responseId, user.id, zone, source, content.trim(), now, now).run();
  }

  return jsonResponse({
    id: responseId,
    user_id: user.id,
    zone,
    source,
    content: content.trim(),
    updated_at: now,
  });
}
