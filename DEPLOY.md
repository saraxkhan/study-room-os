# Deployment Guide: Study Room OS ($0 Free Tier)

This guide provides click-by-click instructions for deploying Study Room OS to production using free tiers:

- **apps/web** -> **Vercel Hobby** ($0)
- **apps/collab** -> **Render Free Web Service** ($0)
- **Database & Auth** -> **Supabase Free Tier** ($0)
- **Audio / Voice** -> **LiveKit Cloud Free Tier** ($0)
- **Transcription** -> **Groq Cloud Free Tier** ($0)
- **AI Reports & Flashcards** -> **Google AI Studio / Gemini Free Tier** ($0)

---

## Part 1: Prerequisites & Free Tier Accounts

Before deploying, ensure you have created free accounts at:

1. **GitHub** (repository host)
2. **Supabase** (database, auth, realtime)
3. **Render** (collab WebSocket server)
4. **Vercel** (Next.js frontend application)
5. **LiveKit Cloud** (WebRTC voice chat)
6. **Groq Cloud** (Whisper audio transcription)
7. **Google AI Studio** (Gemini LLM)

---

## Part 2: Collab Server on Render Free (`apps/collab`)

Deploy the Hocuspocus WebSocket collaboration server first so you have its URL for Vercel.

### Method A: Deploy via Render Blueprint (Recommended)

1. Log in to [Render Dashboard](https://dashboard.render.com).
2. Click **New +** in the top navigation and select **Blueprint**.
3. Connect your GitHub repository (`study-room-os`).
4. Render will automatically detect [`render.yaml`](./render.yaml).
5. In the configuration screen, provide the secret environment variable values when prompted:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
6. Click **Apply**. Render will install dependencies and start the server.

### Method B: Manual Web Service Setup

1. Log in to [Render Dashboard](https://dashboard.render.com).
2. Click **New +** -> **Web Service**.
3. Select your repository (`study-room-os`).
4. Configure the service settings:
   - **Name:** `study-room-collab`
   - **Region:** Choose the region closest to your users (e.g., Oregon or Frankfurt).
   - **Branch:** `main`
   - **Root Directory:** Leave blank (monorepo root).
   - **Runtime:** `Node`
   - **Build Command:** `pnpm install --frozen-lockfile && pnpm --filter collab build`
   - **Start Command:** `pnpm --filter collab start`
   - **Instance Type:** `Free`
5. Expand **Advanced** and set:
   - **Health Check Path:** `/health`
6. Under **Environment Variables**, add:
   - `NODE_VERSION` (value: `22`)
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
7. Click **Create Web Service**.
8. Once deployed, copy your Render service URL (e.g., `https://study-room-collab.onrender.com`).
   _Note: For WebSocket connections, the protocol is `wss://study-room-collab.onrender.com`._

> **Render Free Tier Note:** Free instances spin down after 15 minutes of inactivity. The first connection after sleep will take ~50 seconds to wake up.

---

## Part 3: Web Application on Vercel Hobby (`apps/web`)

Deploy the Next.js frontend to Vercel Hobby.

### Step-by-Step Instructions

1. Log in to [Vercel Dashboard](https://vercel.com/dashboard).
2. Click **Add New...** -> **Project**.
3. Import your GitHub repository (`study-room-os`).
4. In the **Configure Project** screen:
   - **Project Name:** `study-room-os` (or your choice).
   - **Framework Preset:** `Next.js`
   - **Root Directory:** Click **Edit** and select `apps/web`. Click **Continue**.
   - Keep default Build and Output Settings (`next build`).
5. Expand the **Environment Variables** section and add the following variable names:

| Variable Name                   | Description                                                                      |
| ------------------------------- | -------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`      | Your Supabase project URL (`https://xyz.supabase.co`)                            |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Your Supabase anonymous public key                                               |
| `SUPABASE_SERVICE_ROLE_KEY`     | Your Supabase service role key (Server-only)                                     |
| `NEXT_PUBLIC_COLLAB_WS_URL`     | WebSocket URL of your Render collab server (`wss://<service-name>.onrender.com`) |
| `NEXT_PUBLIC_APP_URL`           | Production app URL (`https://<project-name>.vercel.app`)                         |
| `NEXT_PUBLIC_LIVEKIT_URL`       | _(Optional)_ LiveKit Cloud WebSocket URL (`wss://<project>.livekit.cloud`)       |
| `LIVEKIT_API_KEY`               | _(Optional)_ LiveKit API Key                                                     |
| `LIVEKIT_API_SECRET`            | _(Optional)_ LiveKit API Secret                                                  |
| `GEMINI_API_KEY`                | _(Optional)_ Google AI Studio API Key                                            |
| `AI_MODEL`                      | Flash model (default: `gemini-2.5-flash`)                                        |
| `GROQ_API_KEY`                  | _(Optional)_ Groq Cloud API Key                                                  |
| `TRANSCRIBE_MODEL`              | Groq Whisper model (default: `whisper-large-v3-turbo`)                           |
| `UPSTASH_REDIS_REST_URL`        | _(Optional)_ Upstash Redis REST URL for distributed rate limiting                |
| `UPSTASH_REDIS_REST_TOKEN`      | _(Optional)_ Upstash Redis REST Token                                            |
| `NEXT_PUBLIC_WHITEBOARD`        | _(Optional)_ `tldraw` (default) or `fallback` (lightweight canvas)               |

6. Click **Deploy**.
7. Vercel will install dependencies via pnpm, run `next build`, and deploy the application.

---

## Part 4: Verification Checklist

1. **Collab Health Check:**
   Visit `https://<your-collab-service>.onrender.com/health` in your browser.
   It should return JSON: `{"ok":true,"service":"collab","uptime":...}`.

2. **Landing Page:**
   Visit `https://<your-project>.vercel.app/`.
   Verify the landing page loads with the hero, features, and sign-in links.

3. **Login & Auth:**
   Visit `/login` and request a magic link.
   _Ensure you have added your Vercel URL to Supabase -> Authentication -> URL Configuration -> Redirect URLs._

4. **Study Room & Collaboration:**
   Create a room in `/dashboard`, share the invite link `/r/<slug>`, and verify:
   - Whiteboard syncing
   - Rich-text note editor live cursors
   - Synced Pomodoro timer
