import {
  buildSessionCookieHeader,
  createSessionToken,
  isAuthenticatedRequest,
  jsonResponse,
  readBoundedJson,
  TierlistEnv,
  verifyPassphrase,
  verifySameOrigin,
} from './_shared';

export const onRequestGet: PagesFunction<TierlistEnv> = async ({ request, env }) => {
  const authenticated = await isAuthenticatedRequest(request, env);
  return jsonResponse({ authenticated }, 200, { 'Cache-Control': 'no-store' });
};

export const onRequestPost: PagesFunction<TierlistEnv> = async ({ request, env }) => {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: 'Cross-origin requests are not allowed.' }, 403);
  }

  const storedHash = env.TIERLIST_ADMIN_PASS_HASH?.trim();
  const sessionSecret = env.TIERLIST_SESSION_SECRET?.trim();
  if (!storedHash || !sessionSecret) {
    return jsonResponse(
      {
        error:
          'Edit authentication is not configured. Set TIERLIST_ADMIN_PASS_HASH and TIERLIST_SESSION_SECRET.',
      },
      503,
      { 'Cache-Control': 'no-store' }
    );
  }

  const parsed = await readBoundedJson<{ passphrase?: unknown }>(request, 4096);
  if (!parsed.ok) {
    return jsonResponse({ error: parsed.error }, parsed.status, {
      'Cache-Control': 'no-store',
    });
  }

  const passphrase =
    typeof parsed.data.passphrase === 'string' ? parsed.data.passphrase : '';
  if (!passphrase || passphrase.length > 256) {
    return jsonResponse({ error: 'Passphrase is required.' }, 400, {
      'Cache-Control': 'no-store',
    });
  }

  const valid = await verifyPassphrase(passphrase, storedHash);
  if (!valid) {
    return jsonResponse({ error: 'Incorrect passphrase.' }, 401, {
      'Cache-Control': 'no-store',
    });
  }

  const token = await createSessionToken(sessionSecret);
  const cookieHeader = buildSessionCookieHeader(request, token);

  return jsonResponse({ authenticated: true }, 200, {
    'Cache-Control': 'no-store',
    'Set-Cookie': cookieHeader,
  });
};

export const onRequestDelete: PagesFunction<TierlistEnv> = async ({ request }) => {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: 'Cross-origin requests are not allowed.' }, 403);
  }

  const clearCookie = buildSessionCookieHeader(request, '', 0);
  return jsonResponse({ authenticated: false }, 200, {
    'Cache-Control': 'no-store',
    'Set-Cookie': clearCookie,
  });
};
