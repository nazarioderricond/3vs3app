const DEFAULT_SUPABASE_URL = 'https://etbpjlpbzvqcpphsywgu.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImV0YnBqbHBienZxY3BwaHN5d2d1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjM5NzYxODQsImV4cCI6MjA3OTU1MjE4NH0.8NkLYP-bddMIr8j214H3awNJNqsR_Aq89gAU-H6XTCM';

async function fetchWithTimeout(url, options = {}, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  // Optional protection if CRON_SECRET is configured in Vercel Environment Variables
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && req.headers.authorization !== `Bearer ${cronSecret}`) {
    return res.status(401).json({ ok: false, error: 'Unauthorized' });
  }

  const supabaseUrl = process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL;
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY;
  const timestamp = new Date().toISOString();

  let restStatus = null;
  let restError = null;

  try {
    const restResponse = await fetchWithTimeout(
      `${supabaseUrl}/rest/v1/seasons?select=id&limit=1`,
      {
        method: 'GET',
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
        },
      }
    );

    restStatus = restResponse.status;
    if (restStatus === 200 || restStatus === 206) {
      return res.status(200).json({
        ok: true,
        source: 'rest',
        status: restStatus,
        timestamp,
      });
    }
  } catch (err) {
    restError = err && err.message ? err.message : String(err);
  }

  let authStatus = null;
  let authError = null;

  try {
    const authResponse = await fetchWithTimeout(`${supabaseUrl}/auth/v1/health`, {
      method: 'GET',
      headers: {
        apikey: supabaseAnonKey,
      },
    });

    authStatus = authResponse.status;
    if (authStatus === 200) {
      return res.status(200).json({
        ok: true,
        source: 'auth-health',
        status: authStatus,
        restStatus,
        timestamp,
      });
    }
  } catch (err) {
    authError = err && err.message ? err.message : String(err);
  }

  return res.status(502).json({
    ok: false,
    error: 'Supabase keep-alive failed (project may be paused)',
    restStatus,
    restError,
    authStatus,
    authError,
    timestamp,
  });
};
