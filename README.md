# Runalyzer

A personal running coach powered by Gemini and your Strava history. Available as a CLI or a local web UI.

Ask questions about your training, spot trends, and get coaching advice grounded in your actual workout data — not generic advice.

## How it works

```
Strava API → sync script → SQLite DB → context builder → Gemini → you
```

Your full activity history lives in a local SQLite database. When you start a chat, a context builder assembles a system prompt with:
- Your training methodology (polarized training, HR zones)
- Your athlete profile and personal records
- Full detail for the last 6 weeks of runs (splits, HR, pace)
- Monthly summaries for older history

Gemini sees all of this before you ask your first question.

## Quick start

```bash
bash setup.sh
```

That's it. The script handles everything: checks Node.js, installs dependencies, walks you through getting your API keys, connects Strava, syncs your activities, and starts the app.

---

## Manual setup

If you prefer to run steps individually:

### 1. Create a Strava API app

1. Go to [strava.com/settings/api](https://www.strava.com/settings/api)
2. Create an app (name and website don't matter for personal use)
3. Set **Authorization Callback Domain** to `localhost`
4. Copy your **Client ID** and **Client Secret**

### 2. Get a Gemini API key

1. Go to [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey) and log in with your Google account
2. Click **Create API key**
3. Copy the key — it's only shown once

> **Important:** Use AI Studio to create the key, not the Google Cloud Console. Keys created via GCP may have a free tier quota of 0. If you get a 429 error on first use, double-check this.

### 3. Configure environment

```bash
cp .env.example .env
```

Fill in `.env`:

```bash
STRAVA_CLIENT_ID=your_client_id
STRAVA_CLIENT_SECRET=your_client_secret
GEMINI_API_KEY=your_gemini_key
```

### 4. Install dependencies

```bash
npm install
```

### 5. Authorize with Strava

```bash
npm run auth
```

This opens your browser to authorize the app. After approving, your tokens are stored in the local database.

### 6. Sync your activities

```bash
npm run sync
```

Fetches all your runs from Strava. Full splits and lap data are synced for the most recent 60 days; older activities are stored as summaries. The sync also builds weekly aggregates used for historical context.

This may take a few minutes if you have a large history. Strava's rate limit is 100 requests per 15 minutes, so the sync fetches activity lists in bulk and only requests full detail for recent runs.

### 7. Start chatting

**Web UI (recommended):**

```bash
npm run dev
```

Opens a local web server. The terminal will print the URL — open it in your browser. The web UI supports markdown rendering, example prompts, and a Sync button.

**CLI:**

```bash
npm start
```

| Command | Description |
|---------|-------------|
| `sync`  | Re-sync Strava data and refresh context |
| `exit`  | Quit |

### Production web server

To run the web UI as a single server (no Vite dev server):

```bash
npm run build:client   # compile the React app
npm run serve          # serve everything from http://localhost:3001
```

## Example questions

- *How have my long runs been trending over the last 3 months?*
- *Am I doing enough easy running? Break down my easy vs hard ratio.*
- *What was my best 10K effort and when did I run it?*
- *Build me a 4-week plan to peak for a half marathon.*
- *My legs have been heavy lately — what does my recent load look like?*

## Configuration

All options are set in `.env`. Only the three keys above are required.

| Variable | Default | Description |
|----------|---------|-------------|
| `STRAVA_CLIENT_ID` | — | Required |
| `STRAVA_CLIENT_SECRET` | — | Required |
| `GEMINI_API_KEY` | — | Required |
| `STRAVA_REDIRECT_PORT` | `3000` | Port for OAuth callback (change if 3000 is in use) |
| `GEMINI_MODEL` | `gemini-2.5-flash-lite` | Gemini model to use |
| `DB_PATH` | `./data/runalyzer.db` | Path to SQLite database file |
| `PORT` | `3001` | Port for the web server (`npm run serve` / `npm run dev:server`) |
| `VITE_PORT` | `5173` | Port for the Vite dev server (`npm run dev`) |

## Project structure

```
src/
├── config.ts              — environment variable loading and validation
├── index.ts               — CLI entrypoint (npm start)
├── server.ts              — web server entrypoint (npm run serve / dev)
├── db/
│   ├── schema.ts          — database tables
│   └── client.ts          — database connection
├── strava/
│   ├── auth.ts            — OAuth flow
│   ├── client.ts          — API client with token refresh
│   └── sync.ts            — activity sync and weekly summary rebuild
├── context/
│   ├── builder.ts         — assembles the Gemini system prompt
│   ├── methodology.ts     — training philosophy text
│   ├── athlete.ts         — profile and PRs
│   ├── recent.ts          — last 6 weeks full detail
│   └── history.ts         — older history as monthly table
└── chat/
    └── loop.ts            — streaming CLI chat REPL

web/
├── index.html             — HTML shell
└── src/
    ├── main.tsx           — React entry point
    └── App.tsx            — chat UI component
```

## Data and privacy

All data stays local. The SQLite database is stored at `./data/runalyzer.db` (git-ignored). Nothing is sent to any server other than the Anthropic API for inference and Strava for activity data.

The database file contains your OAuth tokens — keep it private (`chmod 600 data/runalyzer.db` is a good idea).

The web server runs locally only. It does not bind to a public interface by default.
