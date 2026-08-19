const http = require('http');
const fs = require('fs');
const path = require('path');

function loadEnv() {
  const file = path.join(__dirname, '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const i = trimmed.indexOf('=');
    if (i > 0) {
      const key = trimmed.slice(0, i).trim();
      const value = trimmed.slice(i + 1).trim().replace(/^['"]|['"]$/g, '');
      if (!process.env[key]) process.env[key] = value;
    }
  }
}
loadEnv();

const port = Number(process.env.PORT || 8000);
const oddsBase = 'https://api.the-odds-api.com/v4/sports';
const kalshiBase = 'https://external-api.kalshi.com/trade-api/v2';
const recent = new Map();
const oddsCache = new Map();
const kalshiCache = new Map();
const mime = {
  '.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.ico':'image/x-icon',
  '.json':'application/json; charset=utf-8','.txt':'text/plain; charset=utf-8'
};

const ALLOWED_SPORTS = new Set(['americanfootball_nfl','basketball_nba','baseball_mlb','icehockey_nhl']);
const ALLOWED_MARKETS = new Set(['h2h','spreads','totals']);
const clean = (v, max=4000) => String(v ?? '').trim().slice(0, max);

async function fetchJsonWithTimeout(url, timeoutMs=12000, extraHeaders={}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'LinesBook/2.1', ...extraHeaders }
    });
    const text = await response.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text.slice(0, 1200) }; }
    if (!response.ok) {
      const message = data?.message || data?.error || data?.raw || `Upstream returned ${response.status}`;
      const err = new Error(message);
      err.status = response.status;
      err.upstream = data;
      throw err;
    }
    return { data, headers: response.headers };
  } finally {
    clearTimeout(timer);
  }
}

async function cachedFetch(cache, key, ttlMs, url) {
  const cached = cache.get(key);
  if (cached && Date.now() - cached.savedAt < ttlMs) return { ...cached, fromCache: true };
  const result = await fetchJsonWithTimeout(url);
  const entry = { savedAt: Date.now(), value: result.data, headers: result.headers };
  cache.set(key, entry);
  return { ...entry, fromCache: false };
}

function json(res, status, body, extraHeaders={}) {
  res.writeHead(status, {
    'Content-Type':'application/json; charset=utf-8',
    'X-Content-Type-Options':'nosniff',
    'Cache-Control':'no-store',
    ...extraHeaders
  });
  res.end(JSON.stringify(body));
}

function rateLimited(ip) {
  const now = Date.now();
  const hits = (recent.get(ip) || []).filter(t => now - t < 60000);
  if (hits.length >= 5) return true;
  hits.push(now);
  recent.set(ip, hits);
  return false;
}

async function body(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > 32768) {
        reject(new Error('Request body too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try { resolve(JSON.parse(raw || '{}')); } catch { reject(new Error('Invalid JSON')); }
    });
    req.on('error', reject);
  });
}

async function sendEmail(payload) {
  const fields = payload.type === 'feedback' ? {
    Category: clean(payload.category,200), Priority: clean(payload.priority,100), Suggestion: clean(payload.suggestion),
    Name: clean(payload.name,200), Email: clean(payload.email,200), Submitted: clean(payload.submittedAt,100)
  } : payload.type === 'cofounder' ? {
    Name: clean(payload.name,200), Email: clean(payload.email,200), Organization: clean(payload.organization,300),
    LinkedIn: clean(payload.linkedin,500), Portfolio: clean(payload.portfolio,500), Skill: clean(payload.skill,200),
    Project: clean(payload.project), 'Why LinesBook': clean(payload.why), Notes: clean(payload.notes), Submitted: clean(payload.submittedAt,100)
  } : { Email: clean(payload.email,200), Submitted: clean(payload.submittedAt,100) };

  const text = Object.entries(fields).filter(([,v]) => v).map(([k,v]) => `${k}: ${v}`).join('\n\n');
  const subject = payload.type === 'cofounder'
    ? `LinesBook cofounder application: ${fields.Name || fields.Email}`
    : payload.type === 'feedback'
      ? `LinesBook suggestion: ${fields.Category || 'Product feedback'} (${fields.Priority || 'Unspecified'})`
      : `LinesBook early-access request: ${fields.Email}`;

  const emailPayload = {
    from: process.env.FROM_EMAIL || 'LinesBook <onboarding@resend.dev>',
    to: [process.env.NOTIFY_EMAIL || 'granetd6@gmail.com'], subject, text
  };
  if (fields.Email) emailPayload.reply_to = fields.Email;

  const r = await fetch('https://api.resend.com/emails', {
    method:'POST',
    headers:{Authorization:`Bearer ${process.env.RESEND_API_KEY}`,'Content-Type':'application/json'},
    body:JSON.stringify(emailPayload)
  });
  if (!r.ok) throw new Error(`Email provider returned ${r.status}`);
}

function maskKeyConfigured() { return Boolean(process.env.ODDS_API_KEY && process.env.ODDS_API_KEY.trim()); }
function apiErrorPayload(service, err) {
  return {
    error: `${service} request failed.`,
    code: err?.status || 'NETWORK_ERROR',
    detail: process.env.NODE_ENV === 'production' ? undefined : String(err?.message || 'Unknown upstream error').slice(0, 500)
  };
}

const server = http.createServer(async (req, res) => {
  try {
    const requestUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

    if (req.method === 'GET' && requestUrl.pathname === '/api/status') {
      return json(res, 200, {
        ok: true,
        service: 'linesbook',
        version: '2.1.0',
        oddsApiConfigured: maskKeyConfigured(),
        resendConfigured: Boolean(process.env.RESEND_API_KEY),
        kalshiProxy: true,
        serverTime: new Date().toISOString(),
        cacheEntries: oddsCache.size,
        environment: process.env.NODE_ENV || 'development'
      });
    }

    if (req.method === 'GET' && requestUrl.pathname === '/api/odds/health') {
      if (!maskKeyConfigured()) return json(res, 503, { ok:false, configured:false, code:'MISSING_KEY' });
      try {
        const result = await fetchJsonWithTimeout(`${oddsBase}/?apiKey=${encodeURIComponent(process.env.ODDS_API_KEY)}`, 10000);
        return json(res, 200, {
          ok:true, configured:true, sportCount:Array.isArray(result.data)?result.data.length:0,
          quota:{remaining:result.headers.get('x-requests-remaining'), used:result.headers.get('x-requests-used')}
        });
      } catch (err) {
        console.error('ODDS API HEALTH:', err.status || 'NETWORK', err.message);
        return json(res, 502, { ok:false, configured:true, ...apiErrorPayload('Odds API', err) });
      }
    }

    if (req.method === 'GET' && requestUrl.pathname === '/api/odds') {
      const sport = clean(requestUrl.searchParams.get('sport'), 80);
      const market = clean(requestUrl.searchParams.get('market') || 'h2h', 40);
      if (!ALLOWED_SPORTS.has(sport) || !ALLOWED_MARKETS.has(market)) {
        return json(res, 400, { error:'Invalid sportsbook request.', allowedSports:[...ALLOWED_SPORTS], allowedMarkets:[...ALLOWED_MARKETS] });
      }
      if (!maskKeyConfigured()) return json(res, 503, { error:'ODDS_API_KEY is not configured on the server.', code:'MISSING_KEY' });

      const key = `${sport}:${market}`;
      const url = `${oddsBase}/${sport}/odds?apiKey=${encodeURIComponent(process.env.ODDS_API_KEY)}&regions=us&markets=${encodeURIComponent(market)}&oddsFormat=american&dateFormat=iso`;
      try {
        const result = await cachedFetch(oddsCache, key, 20000, url);
        const remaining = result.headers?.get?.('x-requests-remaining');
        const used = result.headers?.get?.('x-requests-used');
        return json(res, 200, {
          events: Array.isArray(result.value) ? result.value : [],
          source:'THE_ODDS_API',
          cached:Boolean(result.fromCache),
          cachedAt:result.savedAt,
          quota:{remaining: remaining ? Number(remaining) : null, used: used ? Number(used) : null}
        });
      } catch (err) {
        console.error(`ODDS API ${sport}/${market}:`, err.status || 'NETWORK', err.message);
        const stale = oddsCache.get(key);
        if (stale?.value) {
          return json(res, 200, {
            events:Array.isArray(stale.value) ? stale.value : [], source:'THE_ODDS_API_STALE_CACHE', cached:true,
            stale:true, cachedAt:stale.savedAt, warning:'Live refresh failed; showing the most recent successful response.'
          });
        }
        return json(res, 502, apiErrorPayload('Sportsbook', err));
      }
    }

    if (req.method === 'GET' && requestUrl.pathname === '/api/kalshi/markets') {
      try {
        const result = await cachedFetch(kalshiCache, 'open-markets', 60000, `${kalshiBase}/markets?limit=200&status=open`);
        return json(res, 200, result.value);
      } catch (err) {
        console.error('Kalshi markets:', err.status || 'NETWORK', err.message);
        return json(res, 502, apiErrorPayload('Kalshi', err));
      }
    }

    if (req.method === 'GET' && requestUrl.pathname === '/api/kalshi/candlesticks') {
      try {
        const ticker = clean(requestUrl.searchParams.get('ticker'), 120);
        const start = Number(requestUrl.searchParams.get('start'));
        const end = Number(requestUrl.searchParams.get('end'));
        const period = Number(requestUrl.searchParams.get('period'));
        if (!/^[A-Z0-9._-]+$/i.test(ticker) || !Number.isInteger(start) || !Number.isInteger(end) || ![1,60,1440].includes(period)) {
          return json(res,400,{error:'Invalid candlestick request.'});
        }
        const params = new URLSearchParams({market_tickers:ticker,start_ts:String(start),end_ts:String(end),period_interval:String(period),include_latest_before_start:'true'});
        const result = await cachedFetch(kalshiCache, `candles:${ticker}:${start}:${end}:${period}`, 300000, `${kalshiBase}/markets/candlesticks?${params}`);
        return json(res,200,result.value);
      } catch (err) {
        console.error('Kalshi candlesticks:', err.status || 'NETWORK', err.message);
        return json(res,502,apiErrorPayload('Kalshi history', err));
      }
    }

    if (req.method === 'POST' && requestUrl.pathname === '/api/contact') {
      const ip = req.socket.remoteAddress || 'unknown';
      if (rateLimited(ip)) return json(res,429,{error:'Too many submissions. Try again shortly.'});
      if (!process.env.RESEND_API_KEY) return json(res,503,{error:'Email delivery is not configured.'});
      const data = await body(req);
      const type = clean(data.type,30), email = clean(data.email,200);
      if (!['cofounder','waitlist','feedback'].includes(type)) return json(res,400,{error:'Invalid form type.'});
      if (type === 'waitlist' && !/^\S+@\S+\.\S+$/.test(email)) return json(res,400,{error:'A valid email is required.'});
      if (type === 'cofounder' && (!/^\S+@\S+\.\S+$/.test(email) || !clean(data.name,200))) return json(res,400,{error:'Name and a valid email are required.'});
      if (type === 'feedback') {
        if (!clean(data.suggestion,4000)) return json(res,400,{error:'Suggestion text is required.'});
        if (email && !/^\S+@\S+\.\S+$/.test(email)) return json(res,400,{error:'Enter a valid email or leave it blank.'});
      }
      await sendEmail({...data,type,email});
      return json(res,200,{ok:true});
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') return json(res,405,{error:'Method not allowed'});
    const urlPath = decodeURIComponent(requestUrl.pathname);
    let file = path.join(__dirname, urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/,''));
    if (!file.startsWith(__dirname)) return json(res,403,{error:'Forbidden'});
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(__dirname,'index.html');
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, {
      'Content-Type':mime[ext] || 'application/octet-stream',
      'X-Content-Type-Options':'nosniff',
      'Referrer-Policy':'strict-origin-when-cross-origin',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600'
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  } catch (err) {
    console.error('SERVER ERROR:', err);
    return json(res,500,{error:'Server error'});
  }
});

server.listen(port,'0.0.0.0',()=>console.log(`LinesBook v2.1 running on port ${port}`));
