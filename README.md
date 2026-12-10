# IdeaForge — Venture, Project & Hackathon Feasibility Studio

An evidence-backed feasibility analyzer and solution architect for new ventures, engineering projects, and hackathons. Combines live public data (GitHub, OpenAlex scholarly graph, Hacker News, Wikipedia) with persistent server-side AI synthesis and Admin/User role separation.

## Quick Start (After PC Restart)

1. Double-click **`Start-IdeaForge.bat`** (or run `node server.mjs` in this directory).
2. Open **http://localhost:3847** in your browser.
   > **Note:** Always open `http://localhost:3847` (not `file:///.../public/index.html`) so the backend API and ES modules work properly.

## Current Saved State

- **Server-side Gemini API key**: Saved persistently in `data/studio-config.json` (excluded from git by `.gitignore`). Default engine: `gemini` (`gemini-3.5-flash-lite`).
- **Remaining setup when you next open the app**:
  1. Click **Setup Admin / Sign In** -> **Admin Access** to create your **Admin Passcode** (and optionally add your Admin Gmail address).
  2. *(Optional, to enable Google Sign-In)*:
     - Create an OAuth 2.0 Web Client ID in [Google Cloud Console Credentials](https://console.cloud.google.com/apis/credentials) with Authorized JavaScript origins `http://localhost:3847` and `http://localhost`.
     - Paste the Client ID and Admin Google Email(s) in **Admin Console -> Google Sign-In & Policies** and click **Save Admin Settings**.

## Project Structure

- `server.mjs` — Local HTTP server serving `public/` and delegating `/api/*` to `lib/app-handler.mjs`.
- `api/[...path].mjs` & `vercel.json` — Vercel serverless entrypoint & static output configuration (`public/`).
- `lib/app-handler.mjs` — Shared API router for local Node server and Vercel serverless functions.
- `lib/store.mjs` — Persistent disk storage locally (`data/studio-config.json`) + environment-variable / `/tmp` support on Vercel.
- `lib/evidence.mjs` — Live data gatherers for GitHub, OpenAlex, Hacker News, and Wikipedia.
- `lib/ai.mjs` — Gemini, Groq, and OpenRouter connectors + Empirical Preview fallback.
- `public/index.html`, `public/styles.css`, `public/app.js` — Role-aware UI, intake wizard, SVG radar/trend charts, exports (Markdown & Print/PDF), AI advisor, Sign-In modal, and Admin Console.
- `Start-IdeaForge.bat` — One-click Windows launcher.

## Deploy on Vercel

1. Import this GitHub repository into [Vercel](https://vercel.com/new) (Framework Preset: **Other**).
2. Add these **Environment Variables** in Vercel Project Settings so secrets and admin access persist across serverless cold starts:
   - `GEMINI_API_KEY` — Your free Google Gemini API key
   - `DEFAULT_PROVIDER` — `gemini`
   - `DEFAULT_MODEL` — `gemini-3.5-flash-lite`
   - `GOOGLE_CLIENT_ID` — Your Google OAuth 2.0 Web Client ID
   - `ADMIN_EMAILS` — Comma-separated Admin Gmail addresses (e.g., `you@gmail.com`)
   - `SESSION_SECRET` — A random 32+ character string for signing session cookies
   - `ADMIN_PASSCODE` — *(Optional)* Admin passcode fallback
3. After deploying, copy your live `https://<your-app>.vercel.app` URL and add it to **Authorised JavaScript origins** on your OAuth Client in Google Cloud Console so Google Sign-In works on your live URL.
