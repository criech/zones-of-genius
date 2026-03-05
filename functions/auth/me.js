import { getSessionUser, jsonResponse, errorResponse } from '../_shared/auth.js';

export async function onRequestGet(context) {
  const { request, env } = context;

  try {
    const user = await getSessionUser(request, env);

    if (!user) {
      return errorResponse('Not authenticated', 401);
    }

    return jsonResponse({
      user: {
        id: user.id,
        email: user.email,
        mode: user.mode,
      },
    });
  } catch (err) {
    console.error('me error:', err);
    return errorResponse('Something went wrong.', 500);
  }
}
