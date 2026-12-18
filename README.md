# VORTEX — Universal Cloud Game Hub & Launcher

**VORTEX** is a cross-device game library, social hub, and remote PC launcher — inspired by Steam's Non-Steam Games library, rebuilt for the cloud. Keep all your PC games (**Roblox**, **Minecraft**, **Fortnite**, **VALORANT**, custom executables) and launchers (**Steam**, **Epic Games**, **Riot Client**, **Battle.net**, **EA App**, **GOG Galaxy**) in one synced account, chat with friends, pair your computers with the lightweight **VORTEX Desktop Companion**, and launch games with automatic **Cloud Save** syncing from anywhere.

**Live Web App:** [https://vortex-three-sooty.vercel.app](https://vortex-three-sooty.vercel.app)

---

## Start Here (Quick Signposting)

| Who are you? | Where to go |
| :--- | :--- |
| **Player / New User** — want to use VORTEX right now | [Using VORTEX (For Players)](#using-vortex-for-players) |
| **Pairing a PC** — need help with Terminal / Companion setup | [Pairing Your PC (Desktop Companion)](#pairing-your-pc-desktop-companion) |
| **Reviewer / Interviewer** — want to see how it's designed | [Architecture Overview](#architecture-overview) & [Full Architecture Guide](./docs/ARCHITECTURE.md) |
| **Collaborator / Developer** — want to navigate or run the code | [Repository Map](#repository-map) & [Developer Setup](#developer-setup-local) |
| **Self-Hosting** — want to deploy your own public copy | [Deploying Publicly (Supabase + Vercel)](#deploying-publicly-supabase--vercel) |

---

## Key Features

- **Unified Cloud Library:** Sign in from any desktop or mobile browser to view and manage your games, launchers, and web/cloud titles.
- **Desktop Companion (`vortex-companion.cjs`):** Zero-clone standalone Node.js agent for **Windows**, **macOS**, and **Linux** that auto-scans installed games, launches executables/URIs remotely, browses folders, and tracks playtime.
- **Cloud Save Vault:** Upload, version, verify (SHA-256), and restore game save archives (such as Minecraft worlds) stored privately in **Supabase Storage** — manually or automatically before & after play.
- **Friends & Real-Time Style Chats:** Search players by username/display name, send/accept friend requests, exchange direct messages with clickable links, and keep private Saved Notes.
- **Mobile Companion Mode:** On phones, direct game launching is replaced by **Update Game** queueing so you can trigger PC updates on the go.
- **Per-Device Path Overrides & Linked Profiles:** Set different install/save paths per computer and attach gaming handles (Steam, Epic, Roblox, Minecraft, Riot) without storing third-party passwords.

---

## Using VORTEX (For Players)

1. Open **[https://vortex-three-sooty.vercel.app](https://vortex-three-sooty.vercel.app)**.
2. Click **Create Account** and choose your username, display name, email, and password.
3. **Use right away in your browser:** Add web/cloud games, find friends under **Friends**, and message them in **Chats** — no installation needed.
4. **Want to scan & launch games installed on your PC?** Follow the 3-step guide below!

### Pairing Your PC (Desktop Companion)

Browsers cannot directly launch `.exe` games or read save folders on your hard drive, so VORTEX includes a tiny **Desktop Companion** you run on your computer:

1. In VORTEX, open **Devices & Companion** (left sidebar), name your PC, pick your OS (**Windows**, **macOS**, or **Linux**), and click **Generate Pairing Command**.
2. Make sure **Node.js (Free LTS)** is installed on that PC ([nodejs.org](https://nodejs.org/) — skip if you already have it).
3. Open your computer's **Terminal** app *(commands run in Terminal, not in your web browser)*:
   - **Windows:** Press the **Windows key**, type **`PowerShell`**, and press **Enter**.
   - **macOS:** Press **`Cmd (⌘) + Space`**, type **`Terminal`**, and press **Enter**.
   - **Linux:** Press **`Ctrl + Alt + T`** (or open **Terminal** from Apps).
4. Click **Copy Command** in VORTEX, paste it into Terminal, and press **Enter** — or click **Download Launcher** (`.bat` / `.command` / `.sh`) to save a clickable launcher file.
5. Keep that Terminal window open while playing. Your PC will switch to **ONLINE** in VORTEX within seconds!

> **Reconnecting after a PC restart:** You don't need a new token! Just open Terminal and run `node "$HOME/.vortex-companion.cjs"` (Mac/Linux) or `node "$env:USERPROFILE\.vortex-companion.cjs"` (Windows) — or double-click your downloaded launcher file.

---

## Architecture Overview

VORTEX runs as a **Next.js 15 full-stack app** on **Vercel**, backed by **Supabase PostgreSQL** (via Prisma) and **Supabase Storage**, paired with a lightweight **standalone Desktop Companion** downloaded directly from Vercel's CDN.

```mermaid
flowchart LR
    Browser["Desktop & Mobile Browsers"] -->|"HTTPS + JWT Cookie"| Vercel["Vercel (Next.js 15 UI + API + CDN)"]
    PC["User PC Companion (vortex-companion.cjs)"] -->|"Polls every 2s (Bearer Token)"| Vercel
    Vercel -->|"Prisma ORM (PgBouncer)"| Postgres[("Supabase PostgreSQL")]
    Vercel -->|"Storage REST API"| Bucket[("Supabase Storage: cloud-saves")]
```

> **Want the deep dive?** See **[docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)** for:
> - Detailed **High-Level System Topology** & 30-second pitch
> - **Low-Level Module & API Architecture Diagram**
> - **Sequence Diagrams** (Zero-Clone Pairing & Remote Launch + Cloud Save Sync)
> - Full **10-Table Database ERD** & Security Design Decisions

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide Icons |
| **Backend API** | Next.js Route Handlers (`src/app/api/**`), Zod validation |
| **Database & ORM** | Supabase PostgreSQL + Prisma ORM (`@prisma/client`) |
| **File Storage** | Supabase Storage (`cloud-saves` private bucket, with local disk fallback for dev) |
| **Authentication** | `bcryptjs` password hashing + `jose` HS256 JWT in `HttpOnly` cookies; `vx_dev_` Bearer tokens for PCs |
| **Desktop Companion** | TypeScript (`companion/vortex-agent.ts`) + `adm-zip`, bundled with `esbuild` → `public/vortex-companion.cjs` |
| **Hosting** | Vercel (auto-deploys on push to `main`) |

---

## Repository Map

Where to look when contributing or exploring the codebase:

```text
VORTEX/
├── docs/
│   └── ARCHITECTURE.md          # High-level, low-level, sequence & ERD diagrams
├── companion/
│   └── vortex-agent.ts          # Desktop Companion source (app scanner, launcher, save sync)
├── scripts/
│   └── build-companion.mjs      # Bundles vortex-agent.ts → public/vortex-companion.cjs (esbuild)
├── prisma/
│   └── schema.prisma            # PostgreSQL schema (10 models: User, Game, Device, CloudSave, ...)
├── src/
│   ├── app/
│   │   ├── page.tsx             # Root page (detects device/host context, loads shell)
│   │   ├── layout.tsx           # App metadata, fonts & global layout
│   │   └── api/
│   │       ├── auth/            # register, login, logout, me
│   │       ├── games/           # CRUD, launch queueing, mobile update requests
│   │       ├── devices/         # PC pairing, app listing, remote file browser
│   │       ├── companion/       # Heartbeat, job status, browse replies, library sync
│   │       ├── saves/           # Upload, download & delete Cloud Save archives
│   │       ├── friends/         # Search players, send/accept/decline requests
│   │       ├── chats/           # Direct messages & Saved Notes
│   │       ├── accounts/        # Linked third-party gaming profiles
│   │       ├── jobs/            # Launch job history
│   │       └── system/          # Localhost-only app scan & folder browser
│   ├── components/
│   │   ├── VortexShell.tsx      # Auth gate (AuthScreen vs VortexDashboard)
│   │   ├── VortexDashboard.tsx  # Main workspace, library grid, top launch bar
│   │   ├── AddGameModal.tsx     # Installed app picker, browser, manual URL & quick PC pairing
│   │   ├── GameDetailModal.tsx  # Game settings, per-device paths & save history
│   │   ├── DevicesView.tsx      # Beginner-friendly OS Terminal guides & launcher download
│   │   ├── CloudSavesView.tsx   # Cloud Save vault UI
│   │   ├── FriendsView.tsx      # Friends list & Add Friends search hub
│   │   ├── ChatsView.tsx        # Direct chats & Saved Notes UI
│   │   ├── AccountsView.tsx     # Linked gaming accounts manager
│   │   └── AuthScreen.tsx       # Create Account & Sign In screen
│   └── lib/
│       ├── auth.ts              # Password hashing, JWT cookies & device token verification
│       ├── prisma.ts            # Shared Prisma client singleton
│       ├── storage.ts           # Supabase Storage REST adapter (with local fs fallback)
│       ├── companion-setup.ts   # OS detection, Terminal commands & .bat/.command/.sh generator
│       ├── request-context.ts   # Mobile User-Agent & localhost detection
│       ├── launcher.ts          # Local executable & OS app discovery utilities
│       ├── catalog.ts           # Platform metadata & presets
│       ├── chat-links.ts        # Safe URL link parsing for chat messages
│       └── types.ts             # Shared TypeScript DTO interfaces
├── .env.example                 # Template of required environment variables
└── package.json                 # Scripts & dependencies
```

---

## Developer Setup (Local)

### Prerequisites
- **Node.js 18+** (LTS recommended)
- A **PostgreSQL** database (e.g. a free [Supabase](https://supabase.com) project)

### Steps

1. **Clone and install dependencies**
   ```bash
   git clone https://github.com/Arc-y7b/VORTEX.git
   cd VORTEX
   npm install
   ```

2. **Configure environment variables**
   ```bash
   cp .env.example .env
   ```
   Fill in [.env](./.env.example):
   - `DATABASE_URL` — Supabase PostgreSQL transaction pooler URL (`:6543/postgres?pgbouncer=true`)
   - `DIRECT_URL` — Supabase PostgreSQL direct/session URL (`:5432/postgres`)
   - `JWT_SECRET` — Any long random string (`openssl rand -hex 32`)
   - `NEXT_PUBLIC_APP_URL` — `http://localhost:3000` (for local dev)
   - `SUPABASE_URL` & `SUPABASE_SERVICE_ROLE_KEY` & `SUPABASE_STORAGE_BUCKET="cloud-saves"` *(optional locally — if omitted, Cloud Saves fall back to local `./storage/saves/`)*

3. **Push the Prisma schema & build the standalone Companion**
   ```bash
   npx prisma generate
   npx prisma db push
   npm run build:companion
   ```

4. **Start the development server**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

### Useful Scripts

| Command | What it does |
| :--- | :--- |
| `npm run dev` | Runs the Next.js development server on `http://localhost:3000` |
| `npm run build:companion` | Bundles `companion/vortex-agent.ts` → `public/vortex-companion.cjs` |
| `npm run build` | Builds the Companion bundle, generates Prisma Client, and builds Next.js |
| `npm run lint` | Runs Next.js ESLint checks |
| `npm run db:push` | Syncs `prisma/schema.prisma` to your PostgreSQL database |
| `npm run db:studio` | Opens Prisma Studio to inspect database tables visually |
| `npm run companion -- --server <url> --token <token>` | Runs the TypeScript companion directly during local dev |

---

## Deploying Publicly (Supabase + Vercel — £0 Free Tier)

1. **Create a Supabase Project**
   - Create a free project on [supabase.com](https://supabase.com).
   - Under **Connect → ORM → Prisma**, copy `DATABASE_URL` and `DIRECT_URL` (replace `[YOUR-PASSWORD]` with your URL-encoded DB password).
   - Under **Storage → New bucket**, create a **Private** bucket named `cloud-saves`.
   - Under **Project Settings → API Keys**, copy your **Secret (`sb_secret_...`)** key.
   - Run `npx prisma db push` once locally against that database to create all tables.
2. **Deploy on Vercel**
   - Go to [vercel.com](https://vercel.com) → **Add New → Project** → import `Arc-y7b/VORTEX`.
   - Add `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_STORAGE_BUCKET=cloud-saves`.
   - Click **Create Project / Deploy**.
   - Once deployed, add `NEXT_PUBLIC_APP_URL` (Type: **Config**) set to your live `https://....vercel.app` URL and **Redeploy** once.

---

## Troubleshooting

- **`node` is not recognized in Terminal / PowerShell:** Install the free **Node.js LTS** release from [nodejs.org](https://nodejs.org/), close and reopen Terminal, then run the command again.
- **Database password contains special characters (`@`, `:`, `#`, `?`):** URL-encode them in `DATABASE_URL` and `DIRECT_URL` (for example `@` → `%40`, `:` → `%3A`).
- **PC stays `OFFLINE` in VORTEX:** Make sure the Terminal window running the Companion is still open and didn't print a `401` token error. If you unpaired the device in VORTEX, generate a new pairing command.
- **Supabase Free Tier paused after 7 days of inactivity:** Open your Supabase dashboard and click **Restore project** — all your tables and saves remain intact.
