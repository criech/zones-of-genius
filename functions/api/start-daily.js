import { getSessionUser, jsonResponse, errorResponse } from '../_shared/auth.js';
import { DAILY_QUESTIONS } from '../_shared/daily-questions.js';
import { dailyQuestionEmail } from '../_shared/email-templates.js';

export async function onRequestPost(context) {
  const { request, env } = context;

  const user = await getSessionUser(request, env);
  if (!user) return errorResponse('Unauthorized', 401);

  try {
    // Update user mode to 'daily' or 'both'
    const newMode = user.mode === 'deep_dive' ? 'both' : 'daily';
    await env.DB.prepare(
      'UPDATE users SET mode = ? WHERE id = ?'
    ).bind(newMode, user.id).run();

    // Check if they already have daily progress (prevent re-starting)
    const existing = await env.DB.prepare(
      'SELECT day_number FROM daily_progress WHERE user_id = ? ORDER BY day_number DESC LIMIT 1'
    ).bind(user.id).first();

    if (existing) {
      return jsonResponse({
        ok: true,
        message: 'Daily mode already started',
        currentDay: existing.day_number,
      });
    }

    // Create Day 1 progress entry
    const day1 = DAILY_QUESTIONS[0];
    const now = new Date().toISOString();

    await env.DB.prepare(
      'INSERT INTO daily_progress (user_id, day_number, question_id, started_at) VALUES (?, 1, ?, ?)'
    ).bind(user.id, `day_1`, now).run();

    // Send Day 1 email immediately
    const siteUrl = env.SITE_URL || 'https://zonesofgenius.ai';
    const responseUrl = `${siteUrl}/#daily`;
    const fromEmail = env.FROM_EMAIL || 'hello@zonesofgenius.ai';

    const emailHtml = dailyQuestionEmail({
      dayNumber: 1,
      question: day1.question,
      responseUrl,
      userName: null,
    });

    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `Zones of Genius <${fromEmail}>`,
        to: [user.email],
        subject: 'Day 1: Your reflection question',
        html: emailHtml,
      }),
    });

    if (!resendRes.ok) {
      const err = await resendRes.text();
      console.error('Resend API error (start-daily):', err);
      // Don't fail the whole request — daily progress is already created
    }

    return jsonResponse({
      ok: true,
      message: 'Daily mode started',
      currentDay: 1,
    });
  } catch (err) {
    console.error('start-daily error:', err);
    return errorResponse('Something went wrong. Please try again.', 500);
  }
}
