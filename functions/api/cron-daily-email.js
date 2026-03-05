import { jsonResponse, errorResponse } from '../_shared/auth.js';
import { DAILY_QUESTIONS } from '../_shared/daily-questions.js';
import { dailyQuestionEmail } from '../_shared/email-templates.js';

export async function onRequestPost(context) {
  const { request, env } = context;

  // Verify cron secret
  const cronSecret = request.headers.get('X-Cron-Secret');
  if (!cronSecret || cronSecret !== env.SESSION_SECRET) {
    return errorResponse('Forbidden', 403);
  }

  try {
    // Find users who:
    // 1. Are in daily or both mode
    // 2. Have answered their latest question (responded_at IS NOT NULL)
    // 3. Latest day_number < 14
    // 4. Responded at least 20 hours ago (prevent double-sending)
    const qualifyingUsers = await env.DB.prepare(`
      SELECT u.id, u.email, dp.day_number, dp.responded_at
      FROM users u
      INNER JOIN daily_progress dp ON dp.user_id = u.id
      WHERE u.mode IN ('daily', 'both')
        AND dp.responded_at IS NOT NULL
        AND dp.day_number < 14
        AND dp.day_number = (
          SELECT MAX(dp2.day_number)
          FROM daily_progress dp2
          WHERE dp2.user_id = u.id
        )
        AND datetime(dp.responded_at, '+20 hours') <= datetime('now')
    `).all();

    const users = qualifyingUsers.results || [];
    const sent = [];
    const errors = [];

    const siteUrl = env.SITE_URL || 'https://zonesofgenius.ai';
    const fromEmail = env.FROM_EMAIL || 'hello@zonesofgenius.ai';

    for (const user of users) {
      const nextDay = user.day_number + 1;
      const question = DAILY_QUESTIONS.find(q => q.day === nextDay);

      if (!question) {
        errors.push({ userId: user.id, error: `No question for day ${nextDay}` });
        continue;
      }

      try {
        // Insert daily_progress for the new day
        const now = new Date().toISOString();
        await env.DB.prepare(
          'INSERT INTO daily_progress (user_id, day_number, question_id, started_at) VALUES (?, ?, ?, ?)'
        ).bind(user.id, nextDay, `day_${nextDay}`, now).run();

        // Send email
        const responseUrl = `${siteUrl}/#daily`;
        const emailHtml = dailyQuestionEmail({
          dayNumber: nextDay,
          question: question.question,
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
            subject: `Day ${nextDay}: Your reflection question`,
            html: emailHtml,
          }),
        });

        if (!resendRes.ok) {
          const err = await resendRes.text();
          console.error(`Resend error for ${user.email}:`, err);
          errors.push({ userId: user.id, error: 'Email send failed' });
        } else {
          sent.push({ userId: user.id, email: user.email, day: nextDay });
        }
      } catch (err) {
        console.error(`Error processing user ${user.id}:`, err);
        errors.push({ userId: user.id, error: err.message });
      }
    }

    return jsonResponse({
      ok: true,
      processed: users.length,
      sent: sent.length,
      errors: errors.length,
      details: { sent, errors },
    });
  } catch (err) {
    console.error('cron-daily-email error:', err);
    return errorResponse('Cron job failed', 500);
  }
}
