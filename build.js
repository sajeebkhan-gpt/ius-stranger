// Vercel build step: inject the public Supabase values from environment
// variables so the publishable key never has to pass through chat or git.
// Set in Vercel project settings (Production + Preview):
//   SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY  (publishable/anon key only,
//   never the secret/service_role key)
const fs = require("fs");
const url = process.env.SUPABASE_URL || "";
const key = process.env.SUPABASE_PUBLISHABLE_KEY || "";
let s = fs.readFileSync("config.js", "utf8");
s = s.replace("__SUPABASE_URL__", url).replace("__SUPABASE_PUBLISHABLE_KEY__", key);
fs.writeFileSync("config.js", s);
console.log("config.js built:", url ? "Supabase URL set" : "Supabase URL missing",
            key ? "| publishable key set" : "| publishable key missing");
