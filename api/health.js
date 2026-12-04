// Vercel serverless function: GET /api/health
//
// AI School Week 1 — a health check that tests the parts that matter,
// not just whether the homepage loads.
//
// Checks:
//   database — Supabase answers a real query
//   payments — Stripe accepts the secret key
//   email    — the Resend key is configured
//
// Returns HTTP 200 when everything is ok, HTTP 503 when anything fails,
// so an uptime monitor (UptimeRobot) can alert on the status code alone.
// It never returns data, keys or error details: only ok / fail per check.

const TIMEOUT_MS = 5000;

async function withTimeout(promise) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), TIMEOUT_MS)),
  ]);
}

async function checkDatabase() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return "not configured";
  const r = await withTimeout(
    fetch(`${url}/rest/v1/pl_ledger?select=*&limit=1`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    })
  );
  return r.ok ? "ok" : "fail";
}

async function checkPayments() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return "not configured";
  const r = await withTimeout(
    fetch("https://api.stripe.com/v1/balance", { headers: { Authorization: `Bearer ${key}` } })
  );
  return r.ok ? "ok" : "fail";
}

async function checkEmail() {
  return process.env.RESEND_API_KEY ? "ok" : "not configured";
}

async function run(fn) {
  try { return await fn(); } catch { return "fail"; }
}

export default async function handler(req, res) {
  const [database, payments, email] = await Promise.all([
    run(checkDatabase),
    run(checkPayments),
    run(checkEmail),
  ]);
  const checks = { database, payments, email };
  const ok = Object.values(checks).every((v) => v === "ok");

  res.setHeader("Cache-Control", "no-store");
  return res.status(ok ? 200 : 503).json({
    status: ok ? "ok" : "problem",
    checks,
    time: new Date().toISOString(),
  });
}
