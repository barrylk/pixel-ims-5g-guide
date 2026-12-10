const catalogSource = 'https://barrylk.github.io/pixel-ims-5g-guide';
const dataPaths = new Set(['/data/firmware.json', '/data/app-release.json']);

export default {
  async fetch(request, env) {
    const {pathname} = new URL(request.url);
    if (!dataPaths.has(pathname) || !['GET', 'HEAD'].includes(request.method)) {
      return env.ASSETS.fetch(request);
    }

    try {
      const published = await fetch(catalogSource + pathname, {
        method: request.method,
        redirect: 'manual',
        signal: AbortSignal.timeout(4500),
        cf: {cacheEverything: true, cacheTtlByStatus: {'200-299': 300, '300-599': 0}},
      });
      if (published.status === 200 && /^application\/json\b/i.test(published.headers.get('content-type') ?? '')) {
        return new Response(published.body, {
          headers: {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=60'},
        });
      }
    } catch {
      // Serve the bundled catalog while the scheduled publisher is unavailable.
    }
    return env.ASSETS.fetch(request);
  },
};
