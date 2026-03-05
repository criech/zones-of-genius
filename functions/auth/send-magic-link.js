import { generateToken, generateId, jsonResponse, errorResponse } from '../_shared/auth.js';

export async function onRequestPost(context) {
  const { request, env } = context;

  let body;
  try {
    body = await request.json();
  } catch {
    return errorResponse('Invalid JSON body');
  }

  const { email, mode } = body;

  if (!email || typeof email !== 'string' || !email.includes('@')) {
    return errorResponse('A valid email is required');
  }

  const normalizedEmail = email.trim().toLowerCase();

  try {
    // Upsert user
    let user = await env.DB.prepare(
      'SELECT id, email FROM users WHERE email = ?'
    ).bind(normalizedEmail).first();

    if (!user) {
      const id = generateId();
      await env.DB.prepare(
        'INSERT INTO users (id, email, mode, created_at) VALUES (?, ?, ?, datetime("now"))'
      ).bind(id, normalizedEmail, mode || 'deep_dive').run();
      user = { id, email: normalizedEmail };
    }

    // Generate magic link token
    const token = generateToken();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    await env.DB.prepare(
      'UPDATE users SET magic_token = ?, magic_token_expires = ? WHERE id = ?'
    ).bind(token, expiresAt, user.id).run();

    // Build magic link
    const siteUrl = env.SITE_URL || 'https://zonesofgenius.ai';
    const modeParam = mode ? `&mode=${encodeURIComponent(mode)}` : '';
    const magicLink = `${siteUrl}/auth/verify?token=${token}${modeParam}`;

    // Send email via Resend
    const emailHtml = buildEmailHtml(magicLink);
    const fromEmail = env.FROM_EMAIL || 'hello@zonesofgenius.ai';

    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `Zones of Genius <${fromEmail}>`,
        to: [normalizedEmail],
        subject: 'Your Zones of Genius link',
        html: emailHtml,
      }),
    });

    if (!resendRes.ok) {
      const err = await resendRes.text();
      console.error('Resend API error:', err);
      return errorResponse('Failed to send email. Please try again.', 500);
    }

    return jsonResponse({ ok: true });
  } catch (err) {
    console.error('send-magic-link error:', err);
    return errorResponse('Something went wrong. Please try again.', 500);
  }
}

function buildEmailHtml(magicLink) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Your Zones of Genius link</title>
</head>
<body style="margin:0; padding:0; background-color:#f7f5f2; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f7f5f2;">
    <tr>
      <td align="center" style="padding:40px 20px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px; background-color:#ffffff; border-radius:12px; overflow:hidden;">
          <!-- Header -->
          <tr>
            <td style="padding:32px 32px 16px; text-align:center;">
              <h1 style="margin:0; font-size:22px; font-weight:700; color:#2C4A2E; letter-spacing:-0.3px;">
                Zones of Genius
              </h1>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="padding:8px 32px 24px;">
              <p style="margin:0 0 24px; font-size:16px; line-height:1.6; color:#3d3d3d;">
                Click below to continue your Zones of Genius journey.
              </p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center">
                    <a href="${magicLink}" target="_blank"
                       style="display:inline-block; padding:14px 40px; background-color:#2C4A2E; color:#ffffff; font-size:16px; font-weight:600; text-decoration:none; border-radius:8px;">
                      Continue
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding:16px 32px 32px; text-align:center;">
              <p style="margin:0; font-size:13px; color:#999999; line-height:1.5;">
                This link expires in 15 minutes.<br>
                If you didn't request this, you can safely ignore this email.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
