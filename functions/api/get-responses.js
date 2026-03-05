import { getSessionUser, jsonResponse, errorResponse } from '../_shared/auth.js';

export async function onRequestGet(context) {
  const { request, env } = context;

  const user = await getSessionUser(request, env);
  if (!user) return errorResponse('Unauthorized', 401);

  const url = new URL(request.url);
  const source = url.searchParams.get('source');

  let responses;
  if (source === 'deep_dive') {
    responses = await env.DB.prepare(
      'SELECT * FROM responses WHERE user_id = ? AND source = ? ORDER BY created_at'
    ).bind(user.id, 'deep_dive').all();
  } else if (source === 'daily') {
    responses = await env.DB.prepare(
      "SELECT * FROM responses WHERE user_id = ? AND source LIKE 'daily_day_%' ORDER BY created_at"
    ).bind(user.id).all();
  } else {
    responses = await env.DB.prepare(
      'SELECT * FROM responses WHERE user_id = ? ORDER BY created_at'
    ).bind(user.id).all();
  }

  const result = { responses: responses.results };

  // Include daily progress if relevant
  if (source === 'daily' || !source) {
    const progress = await env.DB.prepare(
      'SELECT * FROM daily_progress WHERE user_id = ? ORDER BY day_number'
    ).bind(user.id).all();
    result.daily_progress = progress.results;
  }

  return jsonResponse(result);
}
