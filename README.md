# VORTEX — Universal Cloud Game Hub & Launcher

**VORTEX** is a cross-device game & launcher hub inspired by Steam's Non-Steam Games library—built for the cloud. Store your games (like **Roblox**, **Minecraft**, **Fortnite**, **VALORANT**, and any custom PC game) alongside **game launchers** (**Epic Games Launcher**, **Steam**, **Riot Client**, **Battle.net**, **EA App**, **GOG Galaxy**) in one synced account, pair your PCs with the lightweight **VORTEX Desktop Companion**, and click **Play** from any device with your profiles and Cloud Saves synced automatically.

## Features

- **Cloud-Synced Account & Library** — Sign in from any device to access your full library of games, launchers, and web/cloud titles.
- **Quick-Add Catalog & Custom Games** — One-click presets for Roblox, Minecraft, Epic Games Launcher, Fortnite, Steam, Riot Client, VALORANT, Battle.net, EA App, GOG Galaxy, GeForce NOW, and Xbox Cloud Gaming—plus full support for custom non-Steam executables and URIs.
- **Linked Gaming Accounts & Profiles** — Attach your Roblox, Minecraft, Epic, Steam, Riot, or custom profile handles and optional launch flag templates without storing raw third-party passwords.
- **Cloud Save Vault** — Upload, version, and restore game saves (like Minecraft worlds) manually from the browser or automatically before & after play via the VORTEX Companion.
- **Cross-Platform Desktop Companion (`companion/vortex-agent.ts`)** — Pair any Windows, macOS, or Linux machine to auto-detect installed apps, receive one-click launch jobs, sync saves, and report live playtime.
- **Per-Device Path Overrides** — Configure different executable and save-folder paths per computer (e.g., `%APPDATA%\.minecraft\saves` on Windows vs `~/.minecraft/saves` on Linux).

## Tech Stack

- **Next.js 15** (App Router) + **React 19** + **TypeScript**
- **Tailwind CSS v4**
- **Prisma ORM** + **SQLite** (easy to swap to PostgreSQL for cloud hosting)
- **bcryptjs** + **jose** JWT HTTP-only cookie authentication
- **VORTEX Companion Agent** (`tsx` + `adm-zip`)

## Getting Started

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment**
   ```bash
   cp .env.example .env
   ```

3. **Initialize the database**
   ```bash
   npx prisma generate
   npx prisma db push
   ```

4. **Run the VORTEX web app**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) and create your VORTEX account.

## Running the VORTEX Desktop Companion

1. Open **VORTEX → Devices & Companion** and click **Generate Pairing Command**.
2. Follow the on-screen **Windows (PowerShell)**, **macOS (Terminal)**, or **Linux (Terminal)** instructions — either copy-paste the single self-contained Terminal command (downloads `/vortex-companion.cjs` automatically, no repo clone needed) or click **Download Launcher** (`.bat` / `.command` / `.sh`).
3. Keep the Terminal window open while playing. Your device will appear **ONLINE** in VORTEX with its auto-detected launchers & games. Select it in the top bar's **"Launch on"** selector and press **Play** on any game!

*(For local development inside this repo, you can also run `npm run companion -- --server http://localhost:3000 --token vx_dev_your_token_here`.)*
