const actions = new Set(['visit', 'save_contact', 'phone', 'sms', 'email', 'portfolio', 'quote_request']);

export function onRequest({ request, env }) {
  const url = new URL(request.url);
  const headers = { 'Cache-Control': 'no-store' };

  if (request.method !== 'POST') {
    return new Response(null, { status: 405, headers: { ...headers, Allow: 'POST' } });
  }
  if (request.headers.get('Origin') !== url.origin || request.headers.get('Sec-GPC') === '1' || request.headers.get('DNT') === '1') {
    return new Response(null, { status: 403, headers });
  }
  const action = url.searchParams.get('event');
  if (!actions.has(action)) return new Response(null, { status: 400, headers });
  if (!env.CARD_ANALYTICS) return new Response(null, { status: 503, headers });

  env.CARD_ANALYTICS.writeDataPoint({ indexes: [action], blobs: [action] });
  return new Response(null, { status: 204, headers });
}
