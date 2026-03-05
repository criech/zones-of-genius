import { getSessionUser, jsonResponse, errorResponse } from '../_shared/auth.js';
import { DAILY_QUESTIONS } from '../_shared/daily-questions.js';

export async function onRequestGet(context) {
  const { request, env } = context;

  const user = await getSessionUser(request, env);
  if (!user) return errorResponse('Unauthorized', 401);

  const progress = await env.DB.prepare(
    'SELECT * FROM daily_progress WHERE user_id = ? ORDER BY day_number'
  ).bind(user.id).all();

  const progressMap = {};
  for (const row of progress.results) {
    progressMap[row.day_number] = row;
  }

  // Build enriched progress with question text
  const days = DAILY_QUESTIONS.map(q => {
    const p = progressMap[q.day] || null;
    return {
      day_number: q.day,
      zone: q.zone,
      question: q.question,
      started_at: p?.started_at || null,
      responded_at: p?.responded_at || null,
    };
  });

  // Current day = first day without a responded_at
  const completedDays = days.filter(d => d.responded_at).length;
  const currentDay = days.find(d => !d.responded_at)?.day_number || null;

  return jsonResponse({
    days,
    current_day: currentDay,
    completed: completedDays,
    total: DAILY_QUESTIONS.length,
  });
}
