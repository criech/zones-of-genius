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
    // Find all users in daily/both mode with their start date (Day 1 started_at).
    // Calculate which day they should be on based on elapsed time.
    // Send that day's email if:
    //   - They haven't already been sent it (no daily_progress entry for that day)
    //   - Day is between 2 and 14 (Day 1 is sent at signup)
    const dailyUsers = await env.DB.prepare(`
      SELECT u.id, u.email, dp1.started_at AS daily_start
      FROM users u
      INNER JOIN daily_progress dp1 ON dp1.user_id = u.id AND dp1.day_number = 1
      WHERE u.mode IN ('daily', 'both')
    `).all();

    const users = dailyUsers.results || [];
    const sent = [];
    const errors = [];
    const skipped = [];

    const siteUrl = env.SITE_URL || 'https://zonesofgenius.ai';
    const fromEmail = env.FROM_EMAIL || 'hello@zonesofgenius.ai';
    const now = new Date();

    for (const user of users) {
      try {
        // Calculate which day they're on (day 1 = start day, day 2 = next day, etc.)
        const startDate = new Date(user.daily_start);
        const msElapsed = now.getTime() - startDate.getTime();
        const daysElapsed = Math.floor(msElapsed / (24 * 60 * 60 * 1000));
        const currentDay = daysElapsed + 1; // Day 1 on start day

        // Only send days 2-14 (Day 1 is sent at signup)
        if (currentDay < 2 || currentDay > 14) {
          skipped.push({ userId: user.id, reason: `Day ${currentDay} out of range` });
          continue;
        }

        // Check if daily_progress already exists for this day (already sent)
        const existing = await env.DB.prepare(
          'SELECT day_number FROM daily_progress WHERE user_id = ? AND day_number = ?'
        ).bind(user.id, currentDay).first();

        if (existing) {
          skipped.push({ userId: user.id, reason: `Day ${currentDay} already sent` });
          continue;
        }

        const question = DAILY_QUESTIONS.find(q => q.day === currentDay);
        if (!question) {
          errors.push({ userId: user.id, error: `No question for day ${currentDay}` });
          continue;
        }

        // Insert daily_progress for this day
        const nowIso = now.toISOString();
        await env.DB.prepare(
          'INSERT INTO daily_progress (user_id, day_number, question_id, started_at) VALUES (?, ?, ?, ?)'
        ).bind(user.id, currentDay, `day_${currentDay}`, nowIso).run();

        // Send email
        const responseUrl = `${siteUrl}/#daily`;
        const emailHtml = dailyQuestionEmail({
          dayNumber: currentDay,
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
            subject: `Day ${currentDay}: Your reflection question`,
            html: emailHtml,
          }),
        });

        if (!resendRes.ok) {
          const err = await resendRes.text();
          console.error(`Resend error for ${user.email}:`, err);
          errors.push({ userId: user.id, error: 'Email send failed' });
        } else {
          sent.push({ userId: user.id, email: user.email, day: currentDay });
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
      skipped: skipped.length,
      errors: errors.length,
      details: { sent, skipped, errors },
    });
  } catch (err) {
    console.error('cron-daily-email error:', err);
    return errorResponse('Cron job failed', 500);
  }
}
