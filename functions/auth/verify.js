import { generateToken, setCookieHeader, generateId } from '../_shared/auth.js';
import { DAILY_QUESTIONS } from '../_shared/daily-questions.js';
import { dailyQuestionEmail } from '../_shared/email-templates.js';

export async function onRequestGet(context) {
  const { request, env } = context;

  const url = new URL(request.url);
  const token = url.searchParams.get('token');
  const mode = url.searchParams.get('mode');

  if (!token) {
    return errorPage('Missing token. Please request a new link.');
  }

  try {
    // Look up token and check expiry
    const user = await env.DB.prepare(
      'SELECT id, email FROM users WHERE magic_token = ? AND token_expires > datetime("now")'
    ).bind(token).first();

    if (!user) {
      return errorPage('This link has expired or already been used. Please request a new one.');
    }

    // Clear magic token (one-time use) and set session
    const sessionToken = generateToken();
    const sessionExpires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

    let updateQuery = `
      UPDATE users
      SET magic_token = NULL,
          token_expires = NULL,
          session_token = ?,
          session_expires = ?
    `;
    const bindings = [sessionToken, sessionExpires];

    if (mode) {
      updateQuery += ', mode = ?';
      bindings.push(mode);
    }

    updateQuery += ' WHERE id = ?';
    bindings.push(user.id);

    await env.DB.prepare(updateQuery).bind(...bindings).run();

    // If daily mode, bootstrap Day 1 progress and send Day 1 email
    if (mode === 'daily') {
      const existingDay1 = await env.DB.prepare(
        'SELECT day_number FROM daily_progress WHERE user_id = ? AND day_number = 1'
      ).bind(user.id).first();

      if (!existingDay1) {
        const now = new Date().toISOString();
        await env.DB.prepare(
          'INSERT INTO daily_progress (user_id, day_number, question_id, started_at) VALUES (?, 1, ?, ?)'
        ).bind(user.id, 'day_1', now).run();

        // Send Day 1 email
        try {
          const day1 = DAILY_QUESTIONS[0];
          const siteUrlForEmail = env.SITE_URL || 'https://zonesofgenius.ai';
          const fromEmail = env.FROM_EMAIL || 'hello@zonesofgenius.ai';
          const emailHtml = dailyQuestionEmail({
            dayNumber: 1,
            question: day1.question,
            responseUrl: `${siteUrlForEmail}/#daily`,
            userName: null,
          });

          await fetch('https://api.resend.com/emails', {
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
        } catch (emailErr) {
          console.error('Day 1 email send failed:', emailErr);
        }
      }
    }

    // Determine redirect
    const siteUrl = env.SITE_URL || 'https://zonesofgenius.ai';
    let redirectPath;
    if (mode === 'daily') {
      redirectPath = '/#daily';
    } else if (mode === 'deep_dive') {
      redirectPath = '/#deep-dive';
    } else {
      redirectPath = '/#deep-dive';
    }

    return new Response(null, {
      status: 302,
      headers: {
        'Location': `${siteUrl}${redirectPath}`,
        'Set-Cookie': setCookieHeader(sessionToken),
      },
    });
  } catch (err) {
    console.error('verify error:', err);
    return errorPage('Something went wrong. Please try again.');
  }
}

function errorPage(message) {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Verification Error</title>
  <style>
    body { margin:0; padding:40px 20px; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#f7f5f2; display:flex; justify-content:center; }
    .card { max-width:420px; background:#fff; border-radius:12px; padding:32px; text-align:center; }
    h1 { color:#2C4A2E; font-size:20px; margin:0 0 12px; }
    p { color:#3d3d3d; font-size:15px; line-height:1.6; margin:0; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Zones of Genius</h1>
    <p>${message}</p>
  </div>
</body>
</html>`;

  return new Response(html, {
    status: 400,
    headers: { 'Content-Type': 'text/html;charset=utf-8' },
  });
}
