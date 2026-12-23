# IUS Stranger

Anonymous text chat for University of Scholars (IUS) students.
Same campus. Different stories.

Independent student project, not affiliated with IUS.

## What v1 does

- Home: **Your Department (optional)** and **I Want to Talk About (optional)**
  (CSE / EEE / Textile / English / BBA / MBA; Adda / Study help /
  Senior advice / English practice / Campus). Adda + CSE are pre-selected,
  so Start is one tap.
- Real random 1-on-1 matching. Same talk-about topic is matched first,
  then whoever has waited longest.
- Real online count, typing indicator, icebreaker card, Next / End,
  Report & block, share card.
- Safety: no photos/files, phone/link/social-handle filter on send and
  receive, message rate limit, 500-character limit.
- Privacy: normal chats are broadcast only and are **not saved** to a
  database. A report stores only two anonymous session ids + reason
  (optional table below), never chat text.
- Mobile responsive, Facebook-blue dark design, approved preview look.
- Verified @ius.edu.bd matching is labelled **Coming soon** in v1.
  It is not faked: guest mode is the campus test first.

## How it works

Static site on Vercel (`index.html`, `app.js`, `config.js`) +
Supabase Realtime Presence/Broadcast for the online count, the waiting
lobby, the match claim/accept handshake, and the private room channel
(random room id). Vercel alone cannot hold persistent WebSockets, so
realtime lives in Supabase. No build step, no server to run.

## Launch checklist (the only manual steps)

1. **Create a new Supabase project** named `ius-stranger` in thomas's
   existing Supabase account (free). Do **not** reuse the Update Dental
   Care project. Region: Singapore or Mumbai (closest to Dhaka).
   Wait until the project finishes provisioning.
2. In that project: **Project Settings → API**. The **Project URL** and
   **publishable / anon key** go into Vercel environment variables
   `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (Production + Preview);
   `build.js` injects them into `config.js` at deploy time, so the key
   never passes through chat or git. The publishable key is public by
   design. Never use the secret / service_role key in this site.
3. Optional but recommended: **SQL Editor** → paste
   `supabase-reports.sql` → Run. This enables Report storage.
4. Deploy this folder to Vercel as project `ius-stranger`
   (production), with the two environment variables above set first.
5. Private test before sharing publicly: open the live URL on two
   phones (or phone + laptop), tap Start on both, confirm match,
   messages, typing, Next, Report & block, and the online count.
6. Launch at a fixed hour (8–10 PM) with friends already online —
   a small campus needs density on day 1. Share the link + QR in IUS
   groups only after the two-phone test passes.

Until step 2 is done, the site honestly shows
"Launch setup is not finished yet" and Start is disabled.
There is no simulated stranger in the real build.

## Cost

0 BDT at campus-test scale: Vercel Hobby + Supabase Free.
Watch Supabase Realtime concurrent connections / messages if it grows;
that is the first limit that would matter, not Vercel bandwidth.

## Next after retention

Verified @ius.edu.bd email badge + verified-only matching (needs
Supabase Auth email OTP + private-channel policies so the badge cannot
be spoofed by a modified client), department rooms, then voice.
