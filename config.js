// IUS Stranger public config. The placeholders below are replaced at
// Vercel build time from environment variables (see build.js):
//   SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY
// The publishable/anon key is public by design; Row Level Security
// protects the database. NEVER put the secret/service_role key here.
window.IUS_CONFIG = {
  supabaseUrl: "__SUPABASE_URL__",
  supabaseAnonKey: "__SUPABASE_PUBLISHABLE_KEY__"
};
