import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '..', 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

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
const VR_YT_USER_AGENT =
  'com.google.android.apps.youtube.vr.oculus/1.61.48 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip';
const ANDROID_YT_USER_AGENT =
  'com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip';
const WEB_YT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36';

function pickStreamUserAgent(parsedTarget) {
  const host = parsedTarget.hostname.toLowerCase();
  if (!host.endsWith('.googlevideo.com')) {
    return WEB_YT_USER_AGENT;
  }
  const clientParam = (parsedTarget.searchParams.get('c') || '').toUpperCase();
  if (clientParam === 'ANDROID_VR') return VR_YT_USER_AGENT;
  if (clientParam === 'ANDROID') return ANDROID_YT_USER_AGENT;
  if (clientParam === 'IOS') return IOS_YT_USER_AGENT;
  return WEB_YT_USER_AGENT;
}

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
      const host = parsedTarget.hostname.toLowerCase();
      const allowedStreamHost =
        host.endsWith('.googlevideo.com') ||
        host.endsWith('.saavncdn.com') ||
        host.endsWith('.jiosaavn.com');
      if (parsedTarget.protocol !== 'https:' || !allowedStreamHost) {
        res.statusCode = 403;
        res.end('Disallowed stream host');
        return;
      }

      const controller = new AbortController();
      let clientDisconnected = false;
      let stream = null;
      let connectTimeout = setTimeout(() => controller.abort(), STREAM_TIMEOUT_MS);

      const cleanupStream = () => {
        if (connectTimeout) {
          clearTimeout(connectTimeout);
          connectTimeout = null;
        }
        if (stream && !stream.destroyed) {
          stream.destroy();
        }
      };

      res.on('close', () => {
        if (!res.writableEnded) {
          clientDisconnected = true;
          controller.abort();
          cleanupStream();
        }
      });

      const headers = { 'User-Agent': pickStreamUserAgent(parsedTarget) };
      if (req.headers.range) headers.Range = req.headers.range;

      const upstream = await fetch(parsedTarget.toString(), { headers, signal: controller.signal });
      if (connectTimeout) {
        clearTimeout(connectTimeout);
        connectTimeout = null;
      }
      if (clientDisconnected || res.writableEnded) {
        if (upstream.body) {
          void upstream.body.cancel().catch(() => {});
        }
        return;
      }

      res.statusCode = upstream.status;
      for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
        const val = upstream.headers.get(h);
        if (val) res.setHeader(h, val);
      }
      if (!upstream.body) {
        res.end();
        return;
      }
      stream = Readable.fromWeb(upstream.body);
      stream.on('error', () => {
        cleanupStream();
        if (!res.writableEnded) res.end();
      });
      res.on('error', () => {
        cleanupStream();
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
      let playerUserAgent = isPlayer ? IOS_YT_USER_AGENT : WEB_YT_USER_AGENT;
      if (isPlayer && body) {
        try {
          const parsedBody = JSON.parse(body.toString('utf8'));
          const clientName = String(parsedBody?.context?.client?.clientName || '').toUpperCase();
          if (clientName === 'ANDROID_VR') playerUserAgent = VR_YT_USER_AGENT;
          else if (clientName === 'ANDROID') playerUserAgent = ANDROID_YT_USER_AGENT;
          else if (clientName === 'WEB' || clientName === 'WEB_REMIX' || clientName === 'MWEB') {
            playerUserAgent = WEB_YT_USER_AGENT;
          }
        } catch {
          // keep default
        }
      }

      const upstream = await fetch(targetUrl, {
        method: req.method,
        headers: {
          Origin: 'https://music.youtube.com',
          Referer: 'https://music.youtube.com/',
          'Content-Type': 'application/json',
          'User-Agent': playerUserAgent,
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

    // 2b. JioSaavn direct API proxy for PC/Web
    if (reqUrl.pathname === '/api/saavn') {
      const targetUrl = `https://www.jiosaavn.com/api.php${reqUrl.search}`;
      const upstream = await fetch(targetUrl, {
        method: 'GET',
        headers: {
          'User-Agent': WEB_YT_USER_AGENT,
          Accept: 'application/json, text/plain, */*',
        },
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });
      res.statusCode = upstream.status;
      const ct = upstream.headers.get('content-type');
      if (ct) res.setHeader('Content-Type', ct);
      res.end(await upstream.text());
      return;
    }

    // 2c. Secure AI Music Assistant endpoint (API keys live only in process.env, never in frontend)
    if (reqUrl.pathname === '/api/recognize' && req.method === 'POST') {
      const rawBody = await readBoundedBody(req, 6 * 1024 * 1024);
      const parsed = JSON.parse(rawBody || '{}');
      const auddToken = process.env.AUDD_API_TOKEN;
      if (!auddToken || !parsed.audioBase64) {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(
          JSON.stringify({
            unconfigured: true,
            message: 'Set AUDD_API_TOKEN on the proxy server to enable audio fingerprint recognition.',
          })
        );
        return;
      }
      const form = new URLSearchParams();
      form.set('api_token', auddToken);
      form.set('audio', String(parsed.audioBase64));
      form.set('return', 'spotify');
      const auddRes = await fetch('https://api.audd.io/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });
      const auddData = await auddRes.json();
      const match = auddData?.result;
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          title: match?.title || '',
          artist: match?.artist || '',
          album: match?.album || '',
        })
      );
      return;
    }

    if (reqUrl.pathname === '/api/ai-music' && req.method === 'POST') {
      const bodyBuf = await readBoundedBody(req);
      const parsed = bodyBuf ? JSON.parse(bodyBuf.toString('utf8')) : {};
      const prompt = typeof parsed?.prompt === 'string' ? parsed.prompt.trim().slice(0, 400) : '';
      if (!prompt) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Missing prompt' }));
        return;
      }

      const openAiKey = process.env.OPENAI_API_KEY;
      if (!openAiKey) {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ fallback: true }));
        return;
      }

      const aiRes = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${openAiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content:
                'Return JSON with keys: message (short friendly reply), playlistTitle (2-5 words), searchQueries (array of 2-3 Spotify search strings). Never invent URLs or track IDs.',
            },
            {
              role: 'user',
              content: JSON.stringify({
                prompt,
                currentTrackTitle: parsed?.currentTrackTitle || null,
                currentTrackArtist: parsed?.currentTrackArtist || null,
              }),
            },
          ],
        }),
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });

      if (!aiRes.ok) {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ fallback: true }));
        return;
      }
      const aiJson = await aiRes.json();
      const content = aiJson?.choices?.[0]?.message?.content;
      const structured = typeof content === 'string' ? JSON.parse(content) : null;
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(structured || { fallback: true }));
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
    } else if (fs.existsSync(DIST_DIR)) {
      // 4. Serve exported PC web app bundle from dist/
      const safeRel = decodeURIComponent(reqUrl.pathname).replace(/^\/+/, '');
      let filePath = path.resolve(DIST_DIR, safeRel || 'index.html');
      if (!filePath.startsWith(DIST_DIR)) {
        res.statusCode = 403;
        res.end('Forbidden');
        return;
      }
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(DIST_DIR, 'index.html');
      }
      const ext = path.extname(filePath).toLowerCase();
      res.statusCode = 200;
      res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
      fs.createReadStream(filePath).pipe(res);
      return;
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

export function startProxyServer(port = PORT) {
  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => {
      const addr = server.address();
      const boundPort = typeof addr === 'object' && addr ? addr.port : port;
      console.log(`Viya proxy (Spotify + InnerTube + Saavn + Stream) listening on http://127.0.0.1:${boundPort}`);
      resolve(boundPort);
    });
  });
}

export function closeProxyServer() {
  return new Promise((resolve) => {
    server.close(() => resolve());
    server.closeAllConnections?.();
  });
}

const isDirectRun =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  void startProxyServer(PORT);
}
