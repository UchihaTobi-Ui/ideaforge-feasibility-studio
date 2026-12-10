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

- `server.mjs` — HTTP server, session auth (`HttpOnly` HMAC cookies), Google ID token verification, Admin APIs, and analysis endpoints.
- `lib/store.mjs` — Persistent disk storage (`data/studio-config.json`), `.env` loader, `scrypt` password hashing, and usage logging.
- `lib/evidence.mjs` — Live data gatherers for GitHub, OpenAlex, Hacker News, and Wikipedia.
- `lib/ai.mjs` — Gemini, Groq, and OpenRouter connectors + Empirical Preview fallback.
- `public/index.html`, `public/styles.css`, `public/app.js` — Role-aware UI, intake wizard, SVG radar/trend charts, exports (Markdown & Print/PDF), AI advisor, Sign-In modal, and Admin Console.
- `Start-IdeaForge.bat` — One-click Windows launcher.
