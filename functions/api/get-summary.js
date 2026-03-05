import { getSessionUser, jsonResponse, errorResponse } from '../_shared/auth.js';

export async function onRequestGet(context) {
  const { request, env } = context;

  const user = await getSessionUser(request, env);
  if (!user) return errorResponse('Unauthorized', 401);

  const summary = await env.DB.prepare(
    'SELECT * FROM summaries WHERE user_id = ? ORDER BY created_at DESC LIMIT 1'
  ).bind(user.id).first();

  if (!summary) {
    return jsonResponse({ summary: null });
  }

  let zonesMap;
  try {
    zonesMap = JSON.parse(summary.zones_map);
  } catch {
    zonesMap = summary.zones_map;
  }

  return jsonResponse({
    summary: {
      id: summary.id,
      type: summary.type,
      zones_map: zonesMap,
      narrative: summary.narrative,
      created_at: summary.created_at,
    },
  });
}
