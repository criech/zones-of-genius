import { getSessionUser, errorResponse } from '../_shared/auth.js';

export async function onRequestGet(context) {
  const { request, env } = context;

  const user = await getSessionUser(request, env);
  if (!user) return errorResponse('Unauthorized', 401);

  const url = new URL(request.url);
  const format = url.searchParams.get('format') || 'markdown';

  if (format !== 'markdown') {
    return errorResponse('Only markdown format is currently supported');
  }

  // Fetch latest summary
  const summary = await env.DB.prepare(
    'SELECT * FROM summaries WHERE user_id = ? ORDER BY created_at DESC LIMIT 1'
  ).bind(user.id).first();

  if (!summary) {
    return errorResponse('No summary found. Generate a summary first.', 404);
  }

  let zonesMap;
  try {
    zonesMap = JSON.parse(summary.zones_map);
  } catch {
    return errorResponse('Failed to parse summary data', 500);
  }

  const date = new Date(summary.created_at).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const formatList = (items) => {
    if (!items || items.length === 0) return '- (none identified yet)\n';
    return items.map(item => `- ${item}`).join('\n') + '\n';
  };

  const markdown = `# Your Zones of Genius
*Generated ${date}*

---

## Zone of Genius
*Activities that energize you, create flow, and leverage your unique talents.*

${formatList(zonesMap.genius)}
## Zone of Excellence
*Activities you do extremely well — but that may not truly fulfill you.*

${formatList(zonesMap.excellence)}
## Zone of Competence
*Activities you can do adequately, but others could do just as well.*

${formatList(zonesMap.competence)}
## Zone of Incompetence
*Activities that drain you — delegate or eliminate these.*

${formatList(zonesMap.incompetence)}
---

## Your Genius Zone Narrative

${summary.narrative}

---

## Three Paths Forward

Based on your zones map, consider these next steps:

1. **Protect your Genius Zone** — Block time this week for at least one Genius activity. Guard it fiercely.
2. **Start shedding Incompetence** — Pick one activity from your Incompetence zone. Who could take it on? What would it take to hand it off?
3. **Examine your Excellence trap** — Which Excellence activities are you holding onto for external validation? What would it feel like to do less of one?

---

*Based on the Zones of Genius framework from Gay Hendricks' "The Big Leap"*
`;

  return new Response(markdown, {
    status: 200,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Content-Disposition': 'attachment; filename="zones-of-genius.md"',
    },
  });
}
