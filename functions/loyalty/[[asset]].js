const assetHost = 'https://lukarissas.github.io/LK-LOYALTY/comercial/';
const assetName = /^assets\/[a-zA-Z0-9_-]+\.(?:js|css|woff2|svg|png)$/;

export async function onRequest({ request }) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Método no permitido', { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  const url = new URL(request.url);
  if (url.pathname === '/loyalty') {
    return Response.redirect(new URL('/loyalty/' + url.hash, url.origin), 308);
  }
  const relative = url.pathname.slice('/loyalty/'.length);
  if (relative && !assetName.test(relative)) {
    return new Response('Recurso no encontrado', { status: 404 });
  }
  let source;
  try {
    source = await fetch(new URL(relative, assetHost), { method: request.method, redirect: 'error' });
  } catch {
    return new Response('LK LOYALTY no está disponible temporalmente.', { status: 502 });
  }
  if (!source.ok) {
    return new Response('Recurso de LK LOYALTY no disponible.', { status: source.status === 404 ? 404 : 502 });
  }
  return new Response(source.body, {
    headers: {
      'Content-Type': source.headers.get('Content-Type') || 'application/octet-stream',
      'Cache-Control': relative ? 'public, max-age=86400' : 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
    },
  });
}
