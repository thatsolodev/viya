import http from 'node:http';
import { Readable } from 'node:stream';

const PORT = Number(process.env.PORT) || 8787;
const MAX_BODY_BYTES = 1024 * 1024; // 1 MB
const UPSTREAM_TIMEOUT_MS = 15_000;
const STREAM_TIMEOUT_MS = 25_000;

const ALLOWED_INNERTUBE_PATHS = new Set(['/search', '/player', '/browse', '/next']);
const ALLOWED_SPOTIFY_OPEN_PATHS = new Set(['/api/server-time', '/api/token']);

const SPOTIFY_HEADERS = {
  Origin: 'https://open.spotify.com',
  Referer: 'https://open.spotify.com/',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
};

const IOS_YT_USER_AGENT =
  'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X)';
const WEB_YT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36';

function isAllowedOrigin(origin) {
  if (!origin) return false;
  if (process.env.ALLOWED_ORIGIN && origin === process.env.ALLOWED_ORIGIN) return true;
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
}

function setCorsHeaders(req, res) {
  const origin = req.headers.origin;
  if (isAllowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, app-platform, Range');
  res.setHeader(
    'Access-Control-Expose-Headers',
    'Content-Type, Content-Length, Content-Range, Accept-Ranges'
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

async function readBoundedBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_BODY_BYTES) {
      const err = new Error('Payload too large');
      err.statusCode = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  return chunks.length ? Buffer.concat(chunks) : undefined;
}

const server = http.createServer(async (req, res) => {
  setCorsHeaders(req, res);

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const reqUrl = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);

  try {
    // 1. Stream proxy for googlevideo.com audio streams
    if (reqUrl.pathname === '/api/stream') {
      const target = reqUrl.searchParams.get('url');
      if (!target) {
        res.statusCode = 400;
        res.end('Missing url parameter');
        return;
      }
      let parsedTarget;
      try {
        parsedTarget = new URL(target);
      } catch {
        res.statusCode = 400;
        res.end('Invalid url parameter');
        return;
      }
      if (parsedTarget.protocol !== 'https:' || !parsedTarget.hostname.endsWith('.googlevideo.com')) {
        res.statusCode = 403;
        res.end('Only googlevideo.com HTTPS streams are allowed');
        return;
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), STREAM_TIMEOUT_MS);
      req.on('close', () => {
        clearTimeout(timeout);
        controller.abort();
      });

      const headers = { 'User-Agent': IOS_YT_USER_AGENT };
      if (req.headers.range) headers.Range = req.headers.range;

      const upstream = await fetch(parsedTarget.toString(), { headers, signal: controller.signal });
      clearTimeout(timeout);
      res.statusCode = upstream.status;
      for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
        const val = upstream.headers.get(h);
        if (val) res.setHeader(h, val);
      }
      if (!upstream.body) {
        res.end();
        return;
      }
      const stream = Readable.fromWeb(upstream.body);
      stream.on('error', () => {
        if (!res.writableEnded) res.end();
      });
      stream.pipe(res);
      return;
    }

    // 2. YouTube Music InnerTube proxy (allowlisted endpoints only)
    if (reqUrl.pathname.startsWith('/api/innertube')) {
      const subPath = reqUrl.pathname.replace(/^\/api\/innertube/, '');
      if (!ALLOWED_INNERTUBE_PATHS.has(subPath)) {
        res.statusCode = 403;
        res.end('Disallowed InnerTube endpoint');
        return;
      }
      const targetUrl = `https://music.youtube.com/youtubei/v1${subPath}${reqUrl.search}`;
      const isPlayer = subPath === '/player';
      const body = req.method === 'POST' ? await readBoundedBody(req) : undefined;

      const upstream = await fetch(targetUrl, {
        method: req.method,
        headers: {
          Origin: 'https://music.youtube.com',
          Referer: 'https://music.youtube.com/',
          'Content-Type': 'application/json',
          'User-Agent': isPlayer ? IOS_YT_USER_AGENT : WEB_YT_USER_AGENT,
        },
        body,
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });

      res.statusCode = upstream.status;
      const ct = upstream.headers.get('content-type');
      if (ct) res.setHeader('Content-Type', ct);
      res.end(await upstream.text());
      return;
    }

    // 3. Spotify Open & GQL proxies (allowlisted endpoints only)
    let targetUrl = '';
    const headers = { ...SPOTIFY_HEADERS };

    if (reqUrl.pathname.startsWith('/api/spotify-open')) {
      const subPath = reqUrl.pathname.replace(/^\/api\/spotify-open/, '');
      if (!ALLOWED_SPOTIFY_OPEN_PATHS.has(subPath)) {
        res.statusCode = 403;
        res.end('Disallowed Spotify Open endpoint');
        return;
      }
      targetUrl = `https://open.spotify.com${subPath}${reqUrl.search}`;
    } else if (reqUrl.pathname === '/api/spotify-gql') {
      targetUrl = 'https://api-partner.spotify.com/pathfinder/v2/query';
      headers['app-platform'] = 'WebPlayer';
      if (req.headers.authorization) headers['Authorization'] = req.headers.authorization;
      if (req.headers['content-type']) headers['Content-Type'] = req.headers['content-type'];
    } else {
      res.statusCode = 404;
      res.end('Not found');
      return;
    }

    const body = req.method === 'POST' ? await readBoundedBody(req) : undefined;
    const upstream = await fetch(targetUrl, {
      method: req.method,
      headers,
      body,
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });

    res.statusCode = upstream.status;
    const contentType = upstream.headers.get('content-type');
    if (contentType) res.setHeader('Content-Type', contentType);
    res.end(await upstream.text());
  } catch (err) {
    if (!res.writableEnded) {
      const status = typeof err?.statusCode === 'number' ? err.statusCode : 502;
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          error: status === 413 ? 'Payload too large' : 'Upstream request failed',
        })
      );
    }
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Viya proxy (Spotify + InnerTube + Stream) listening on http://127.0.0.1:${PORT}`);
});
