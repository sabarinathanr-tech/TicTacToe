# GridArena — Multiplayer Strategy Arcade Platform

A full-stack, authoritative multiplayer arcade platform built as a two-folder TypeScript monorepo (`client/` and `server/`) backed by **Supabase** (PostgreSQL + Auth), **Socket.IO**, **Vite PWA**, and **Capacitor Android**.

---

## Architecture Overview

- `supabase/schema.sql` — Idempotent PostgreSQL schema, Row Level Security (RLS), signup triggers, atomic shop RPC (`purchase_store_item`), atomic idempotent match settlement RPC (`settle_match_reward`), safe equip RPC (`equip_store_item`), leaderboard view, and 7 seeded board themes (default `Classic Teal`).
- `server/` — Authoritative Node.js + Express + Socket.IO + TypeScript game server (`GET /health`, `POST /api/shop/buy`, ranked Elo matchmaking, 6-char custom rooms, bot matches, 20s turn clock, 20s reconnect grace period, and Gold/Elo reward settlement).
- `client/` — React + TypeScript + Vite + Tailwind CSS + `vite-plugin-pwa` + Capacitor Android app with offline AI bot mode, live CSS-variable theming, Guest-to-OAuth identity linking, and native deep-link OAuth (`com.gridarena.app://login-callback`).
- `IGameEngine` (`client/src/engine/` & `server/src/engine/`) — Pluggable game engine registry supporting **Classic 3×3 Tic-Tac-Toe** (`tictactoe`) and **Ultimate 9×9 Tic-Tac-Toe** (`ultimate-ttt`), ready for Connect 4, Dots & Boxes, and Reversi.

---

## 1. Supabase Setup

1. Create a new Supabase project.
2. Open the **SQL Editor** and run the entire `supabase/schema.sql` script.
3. In **Authentication → Providers**:
   - Enable **Anonymous Sign-Ins** (for Guest progression).
   - Enable **Google** and/or **Facebook** OAuth providers.
4. In **Authentication → URL Configuration**:
   - Add your web origin (e.g., `http://localhost:5173`, `https://your-site.pages.dev`).
   - Add the Android deep-link redirect URI: `com.gridarena.app://login-callback`.

---

## 2. Local Development

### Server
```bash
cd server
cp .env.example .env
# Fill in SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and CLIENT_ORIGIN
npm install
npm test
npm run dev
```
The server runs on `http://localhost:4000` with `GET /health`.

> **Scaling Note:** Active match state, ranked matchmaking queues, and 6-character custom rooms are stored in-memory for single-instance deployment (Render/Koyeb 1 instance). Scaling across multiple backend instances requires sticky sessions plus `@socket.io/redis-adapter` and a shared Redis store for queues/rooms.

### Client
```bash
cd client
cp .env.example .env
# Fill in VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_SOCKET_SERVER_URL, VITE_APK_DOWNLOAD_URL
npm install
npm run dev
```
The client runs on `http://localhost:5173`.

---

## 3. Production Deployment

### Backend (`server/`) on Render or Koyeb
- **Root Directory:** `server`
- **Build Command:** `npm install && npm run build`
- **Start Command:** `npm start`
- **Health Check Path:** `/health`
- **Environment Variables:**
  - `PORT` (provided by platform or `4000`)
  - `SUPABASE_URL`
  - `SUPABASE_SERVICE_ROLE_KEY`
  - `CLIENT_ORIGIN` (comma-separated allowed origins, e.g. `https://gridarena.pages.dev,https://gridarena.vercel.app`)

### Frontend (`client/`) on Cloudflare Pages or Vercel
- **Root Directory:** `client`
- **Build Command:** `npm install && npm run build`
- **Output Directory:** `dist`
- **Environment Variables:**
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_ANON_KEY`
  - `VITE_SOCKET_SERVER_URL` (your deployed Render/Koyeb URL)
  - `VITE_APK_DOWNLOAD_URL` (e.g. GitHub Releases latest `.apk` URL)

---

## 4. Android APK Build (Capacitor)

```bash
cd client
npm run build
npx cap add android   # Run once if android/ is not yet generated
npx cap sync android
```

### Configure Deep-Link OAuth (`com.gridarena.app://login-callback`)
Ensure `client/android/app/src/main/AndroidManifest.xml` includes this `<intent-filter>` inside the main `<activity>`:
```xml
<intent-filter>
  <action android:name="android.intent.action.VIEW" />
  <category android:name="android.intent.category.DEFAULT" />
  <category android:name="android.intent.category.BROWSABLE" />
  <data android:scheme="com.gridarena.app" android:host="login-callback" />
</intent-filter>
```

### Build Debug / Release APK
```bash
cd client/android
./gradlew assembleDebug
# Or for signed release APK:
./gradlew assembleRelease
```
The generated APK will be under `client/android/app/build/outputs/apk/`.
