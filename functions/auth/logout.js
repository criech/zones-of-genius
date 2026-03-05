import { getSessionUser, jsonResponse, errorResponse } from '../_shared/auth.js';

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    const user = await getSessionUser(request, env);

    if (user) {
      await env.DB.prepare(
        'UPDATE users SET session_token = NULL, session_expires = NULL WHERE id = ?'
      ).bind(user.id).run();
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Set-Cookie': 'session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0',
      },
    });
  } catch (err) {
    console.error('logout error:', err);
    return errorResponse('Something went wrong.', 500);
  }
}
