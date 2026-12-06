// Seed fake members for the "before" app through the public API, exactly like real users:
// sign up (handle_new_user trigger runs), then book via the book_class RPC.
// Usage: node seed-members.mjs <count>   (needs SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
// Supabase limits sign-ups per IP (~30 per 5 min), so keep count <= 20 per run.
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_PUBLISHABLE_KEY;
const count = Number(process.argv[2] ?? 20);
const PASSWORD = "lumen-demo-member"; // shared demo password, public on purpose (fake accounts)

const first = ["Aisha", "Ben", "Chloe", "David", "Elena", "Farid", "Grace", "Hugo", "Ines", "Jonas",
  "Kavya", "Liam", "Mia", "Noah", "Olivia", "Priya", "Quinn", "Rafael", "Sara", "Tomas"];
const last = ["Rahman", "Keller", "Martin", "Rossi", "Novak", "Haddad", "Silva", "Meyer", "Kim", "Okafor"];

let ok = 0, booked = 0, failed = 0;
for (let i = 1; i <= count; i++) {
  const n = String(i).padStart(2, "0");
  const email = `member${n}@lumen-demo.dev`;
  const full_name = `${first[(i - 1) % first.length]} ${last[(i * 7) % last.length]}`;
  const sb = createClient(url, key, { auth: { persistSession: false } });

  let { data, error } = await sb.auth.signUp({ email, password: PASSWORD, options: { data: { full_name } } });
  if (error && /already/i.test(error.message)) {
    ({ data, error } = await sb.auth.signInWithPassword({ email, password: PASSWORD }));
  }
  if (error || !data.session) { failed++; console.log(`${email}: ${error?.message ?? "no session"}`); continue; }
  ok++;

  const from = new Date();
  const to = new Date(Date.now() + 14 * 864e5);
  const { data: classes, error: e2 } = await sb.rpc("class_schedule", { _from: from.toISOString(), _to: to.toISOString() });
  if (e2) { console.log(`${email}: schedule ${e2.message}`); continue; }
  const picks = classes.filter(() => Math.random() < 0.2).slice(0, 5);
  for (const c of picks) {
    const { error: e3 } = await sb.rpc("book_class", { _class_id: c.id });
    if (!e3) booked++;
  }
}
console.log(`members ok ${ok}, failed ${failed}, bookings ${booked}`);
