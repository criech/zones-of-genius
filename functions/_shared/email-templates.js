// Shared email templates for Zones of Genius
// Design system: DM Sans font, forest green #2C4A2E, bg #F0F5EC

function emailWrapper(content) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Zones of Genius</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&display=swap');
  </style>
</head>
<body style="margin:0; padding:0; background-color:#F0F5EC; font-family:'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#F0F5EC;">
    <tr>
      <td align="center" style="padding:40px 20px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px; background-color:#ffffff; border-radius:12px; overflow:hidden; box-shadow:0 1px 3px rgba(0,0,0,0.08);">
          <!-- Header -->
          <tr>
            <td style="padding:32px 32px 16px; text-align:center;">
              <h1 style="margin:0; font-size:20px; font-weight:700; color:#2C4A2E; letter-spacing:-0.3px; font-family:'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif;">
                Zones of Genius
              </h1>
            </td>
          </tr>
          ${content}
        </table>
        <!-- Outer footer -->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
          <tr>
            <td style="padding:20px 32px; text-align:center;">
              <p style="margin:0; font-size:12px; color:#8a8a8a; line-height:1.5; font-family:'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif;">
                Zones of Genius &mdash; Discover what you do best.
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

function greenButton(text, url) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
    <tr>
      <td align="center" style="padding:8px 0;">
        <a href="${url}" target="_blank"
           style="display:inline-block; padding:14px 36px; background-color:#2C4A2E; color:#ffffff; font-size:16px; font-weight:600; text-decoration:none; border-radius:8px; font-family:'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif;">
          ${text}
        </a>
      </td>
    </tr>
  </table>`;
}

export function magicLinkEmail(linkUrl) {
  const content = `
          <!-- Body -->
          <tr>
            <td style="padding:8px 32px 24px;">
              <p style="margin:0 0 24px; font-size:16px; line-height:1.6; color:#3d3d3d; font-family:'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif;">
                Click below to continue your Zones of Genius journey.
              </p>
              ${greenButton('Continue', linkUrl)}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding:16px 32px 32px; text-align:center;">
              <p style="margin:0; font-size:13px; color:#999999; line-height:1.5; font-family:'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif;">
                This link expires in 15 minutes.<br>
                If you didn't request this, you can safely ignore this email.
              </p>
            </td>
          </tr>`;

  return emailWrapper(content);
}

export function dailyQuestionEmail({ dayNumber, question, responseUrl, userName }) {
  const greeting = userName ? `Hi ${userName},` : 'Hi there,';
  const progressWidth = Math.round((dayNumber / 14) * 100);

  const content = `
          <!-- Body -->
          <tr>
            <td style="padding:8px 32px 0;">
              <p style="margin:0 0 4px; font-size:13px; font-weight:600; color:#2C4A2E; text-transform:uppercase; letter-spacing:0.5px; font-family:'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif;">
                Day ${dayNumber} of 14
              </p>
              <!-- Progress bar -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:20px;">
                <tr>
                  <td style="background-color:#E8EDE5; border-radius:4px; height:6px;">
                    <div style="width:${progressWidth}%; background-color:#2C4A2E; border-radius:4px; height:6px;"></div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:0 32px 24px;">
              <p style="margin:0 0 20px; font-size:15px; line-height:1.6; color:#555555; font-family:'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif;">
                ${greeting} here's today's reflection question.
              </p>
              <!-- Question card -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#F0F5EC; border-radius:8px; border-left:4px solid #2C4A2E;">
                <tr>
                  <td style="padding:20px 24px;">
                    <p style="margin:0; font-size:17px; line-height:1.6; color:#2C4A2E; font-weight:500; font-family:'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif;">
                      "${question}"
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:0 32px 16px;">
              ${greenButton('Reflect on this &rarr;', responseUrl)}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding:8px 32px 32px; text-align:center;">
              <p style="margin:0; font-size:13px; color:#999999; line-height:1.6; font-family:'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif;">
                You're building your Zones map. Each answer adds a new piece.
              </p>
            </td>
          </tr>`;

  return emailWrapper(content);
}

export function summaryReadyEmail({ summaryUrl, userName, type }) {
  const greeting = userName ? `Hi ${userName},` : 'Hi there,';

  const isIntermediate = type === 'intermediate';
  const headline = isIntermediate
    ? 'Your progress summary is ready'
    : 'Your Zones of Genius summary is ready';
  const bodyText = isIntermediate
    ? `${greeting} you've made great progress. We've put together an interim look at your Zones map based on your reflections so far. Keep going — there's more to discover.`
    : `${greeting} you did it. After 14 days of reflection, your full Zones of Genius map is ready. This is your personal guide to where you do your best, most energizing work — and what you might want to leave behind.`;
  const buttonText = isIntermediate ? 'View progress summary' : 'View your full summary';

  const content = `
          <!-- Body -->
          <tr>
            <td style="padding:8px 32px 8px;">
              <h2 style="margin:0 0 16px; font-size:18px; font-weight:700; color:#2C4A2E; font-family:'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif;">
                ${headline}
              </h2>
              <p style="margin:0 0 24px; font-size:15px; line-height:1.6; color:#3d3d3d; font-family:'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif;">
                ${bodyText}
              </p>
              ${greenButton(buttonText, summaryUrl)}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding:16px 32px 32px; text-align:center;">
              <p style="margin:0; font-size:13px; color:#999999; line-height:1.5; font-family:'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif;">
                ${isIntermediate ? 'You still have more questions ahead. Each one sharpens the picture.' : 'Thank you for taking this journey.'}
              </p>
            </td>
          </tr>`;

  return emailWrapper(content);
}
