// Shared auth utilities for Workers functions

export function generateToken() {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return Array.from(array, b => b.toString(16).padStart(2, '0')).join('');
}

export function generateId() {
  return crypto.randomUUID();
}

export async function getSessionUser(request, env) {
  const cookie = request.headers.get('Cookie') || '';
  const match = cookie.match(/session=([^;]+)/);
  if (!match) return null;

  const sessionToken = match[1];
  const user = await env.DB.prepare(
    'SELECT id, email, mode FROM users WHERE session_token = ? AND session_expires > datetime("now")'
  ).bind(sessionToken).first();

  return user || null;
}

export function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export function errorResponse(message, status = 400) {
  return jsonResponse({ error: message }, status);
}

export function setCookieHeader(sessionToken, maxAgeDays = 30) {
  const maxAge = maxAgeDays * 24 * 60 * 60;
  return `session=${sessionToken}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
