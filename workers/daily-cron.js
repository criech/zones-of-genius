// Standalone Cloudflare Worker for daily email cron trigger.
// Deploy separately with a cron trigger (e.g., every day at 9am UTC).
//
// wrangler.toml for this worker:
//
//   name = "zones-daily-cron"
//   main = "workers/daily-cron.js"
//   compatibility_date = "2024-01-01"
//
//   [triggers]
//   crons = ["0 15 * * *"]
//
//   [vars]
//   SITE_URL = "https://zonesofgenius.ai"
//
//   # Set via: wrangler secret put SESSION_SECRET

export default {
  async scheduled(event, env, ctx) {
    const siteUrl = env.SITE_URL || 'https://zonesofgenius.ai';

    const response = await fetch(`${siteUrl}/api/cron-daily-email`, {
      method: 'POST',
      headers: {
        'X-Cron-Secret': env.SESSION_SECRET,
        'Content-Type': 'application/json',
      },
    });

    const result = await response.json();

    if (!response.ok) {
      console.error('Cron daily email failed:', JSON.stringify(result));
      throw new Error(`Cron job returned ${response.status}`);
    }

    console.log(`Daily cron complete: ${result.sent} emails sent, ${result.errors} errors`);
  },

  // Allow manual trigger via HTTP for testing
  async fetch(request, env, ctx) {
    if (request.method !== 'POST') {
      return new Response('Method not allowed', { status: 405 });
    }

    // Reuse the scheduled logic
    try {
      await this.scheduled({}, env, ctx);
      return new Response(JSON.stringify({ ok: true }), {
        headers: { 'Content-Type': 'application/json' },
      });
    } catch (err) {
      return new Response(JSON.stringify({ error: err.message }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  },
};
