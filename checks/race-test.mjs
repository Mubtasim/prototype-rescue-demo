// Race test: N members try to book the same class at the same instant.
// Usage: node race-test.mjs <class_id[,class_id...]> <members> [sameUserTaps]  (one round per class id)
//   members      = how many different members fire one booking each (all start together)
//   sameUserTaps = extra parallel bookings by member01 alone (double-tap test), default 0
// Prints how many requests succeeded; the wrapper script counts rows in the database.
import { createClient } from "@supabase/supabase-js";

const [idsArg, nArg, tapsArg] = process.argv.slice(2);
const classIds = idsArg.split(",");
const n = Number(nArg ?? 20);
const taps = Number(tapsArg ?? 0);
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_PUBLISHABLE_KEY;
const PASSWORD = "lumen-demo-member";

async function client(i) {
  const sb = createClient(url, key, { auth: { persistSession: false } });
  const email = `member${String(i).padStart(2, "0")}@lumen-demo.dev`;
  const { error } = await sb.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw new Error(`${email}: ${error.message}`);
  return sb;
}

// Sign everyone in first, so the bookings themselves start together.
const clients = await Promise.all(Array.from({ length: n }, (_, i) => client(i + 1)));
const tapper = taps > 0 ? clients[0] : null;

for (const [round, classId] of classIds.entries()) {
  let release;
  const gate = new Promise((r) => (release = r));
  const fire = (sb) => gate.then(() => sb.rpc("book_class", { _class_id: classId }));
  const jobs = [...clients.map(fire), ...Array.from({ length: taps }, () => fire(tapper))];

  const t0 = performance.now();
  release();
  const results = await Promise.all(jobs);
  const ms = Math.round(performance.now() - t0);

  const ok = results.filter((r) => !r.error).length;
  const reasons = {};
  for (const r of results) if (r.error) reasons[r.error.message] = (reasons[r.error.message] ?? 0) + 1;
  console.log(JSON.stringify({ round: round + 1, classId, requests: jobs.length, succeeded: ok, rejected: reasons, ms }));
}
