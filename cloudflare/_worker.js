const mirror = 'https://barrylk.github.io/pixel-ims-5g-guide';
// Pin range reads to the same video bytes as the bundled MP4s.
const videoMirror = 'https://raw.githubusercontent.com/barrylk/pixel-ims-5g-guide/e81c5a4ecd7bb0d5f75dfcc9f47c4e3b30ae92c3';
const dataPaths = new Set(['/data/firmware.json', '/data/app-release.json']);
const videoPaths = new Set([
  '/assets/pixel-ims-walkthrough-landscape.mp4',
  '/assets/pixel-ims-walkthrough-portrait.mp4',
  '/assets/pixel-ims-full-setup-v2-landscape.mp4',
  '/assets/pixel-why-no-5g-landscape.mp4',
  '/assets/pixel-ims-full-setup-v2-portrait.mp4',
  '/assets/pixel-why-no-5g-portrait.mp4',
  '/assets/pixel-why-apps-break-landscape.mp4',
  '/assets/pixel-why-apps-break-portrait.mp4',
]);

async function serveVideoRange(request, env, pathname, range) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6500);
  try {
    const headers = new Headers({Range: range});
    const ifRange = request.headers.get('If-Range');
    if (ifRange) headers.set('If-Range', ifRange);
    // Pages static assets return 200 for ranges. The mirror supports partial video reads.
    const partial = await fetch(videoMirror + pathname, {headers, redirect: 'manual', signal: controller.signal});
    if (partial.status === 206) {
      const video = new Response(partial.body, partial);
      video.headers.set('Content-Type', 'video/mp4');
      return video;
    }
    if (partial.status === 416) return partial;
    await partial.body?.cancel();
  } catch {
    // Serve the bundled MP4 while the mirror is unavailable.
  } finally {
    clearTimeout(timeout);
  }
  return env.ASSETS.fetch(request);
}

export default {
  async fetch(request, env) {
    const {pathname} = new URL(request.url);
    const range = request.headers.get('Range');
    if (range && request.method === 'GET' && videoPaths.has(pathname)) {
      return serveVideoRange(request, env, pathname, range);
    }
    if (!dataPaths.has(pathname) || !['GET', 'HEAD'].includes(request.method)) {
      return env.ASSETS.fetch(request);
    }

    try {
      const published = await fetch(mirror + pathname, {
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
