# VORTEX — System Architecture & Design Guide

> **Purpose:** This guide provides both a **High-Level Architecture** (for quick explanations, demos, and onboarding) and a **Low-Level Architecture** (exact modules, API boundaries, sequence flows, and database schema) for **VORTEX**.

---

## Quick Signposting

| If you want to understand... | Jump to |
| :--- | :--- |
| The 30-second big picture & cloud hosting topology | [1. High-Level Architecture](#1-high-level-architecture) |
| Exact Next.js components, API routes & core libraries | [2. Low-Level Architecture](#2-low-level-architecture) |
| How remote launching & Cloud Save sync actually work | [3. Core Runtime Flows](#3-core-runtime-flows) |
| All 10 database tables & how they relate | [4. Database Schema (ERD)](#4-database-schema-erd) |
| Auth, Companion build pipeline & key design trade-offs | [5. Security & Design Decisions](#5-security--design-decisions) |

*Looking for setup or user instructions instead? Head back to [README.md](../README.md).*

---

## 1. High-Level Architecture

At a high level, **VORTEX** separates **cloud state** (accounts, game libraries, friends, chats, launch queues, and save archives) from **local PC execution** (scanning installed apps, launching executables, and reading/writing local save folders).

```mermaid
flowchart TB
    subgraph Users["Client Devices (Anywhere in the World)"]
        WebBrowser["Desktop Browser (PC / Mac / Linux)"]
        MobileBrowser["Mobile Browser (Library, Chat, Remote Updates)"]
        GamingPC["User Gaming PC (Windows / macOS / Linux)"]
    end

    subgraph CompanionLayer["Local PC Companion"]
        Agent["VORTEX Desktop Companion (vortex-companion.cjs)"]
        LocalGames["Installed Games, Launchers & Save Folders"]
    end

    subgraph CloudApp["Vercel (Edge CDN + Serverless Compute)"]
        CDN["Static CDN (Assets + /vortex-companion.cjs)"]
        NextUI["Next.js 15 App Router UI (React 19 + Tailwind v4)"]
        NextAPI["Next.js API Routes (Auth, Library, Jobs, Saves, Social)"]
    end

    subgraph CloudData["Supabase Cloud (eu-west-1)"]
        Pooler["PgBouncer Transaction Pooler (Port 6543)"]
        Postgres[("Supabase PostgreSQL Database")]
        Storage[("Supabase Storage (Private cloud-saves Bucket)")]
    end

    WebBrowser -->|"HTTPS (JWT Cookie)"| NextUI
    MobileBrowser -->|"HTTPS (JWT Cookie)"| NextUI
    NextUI -->|"Internal Fetch / SSR"| NextAPI

    GamingPC -->|"1-Line Terminal Command / Launcher"| CDN
    CDN -->|"Downloads Standalone Agent"| Agent
    Agent -->|"HTTPS Polling every 2s (Bearer Token)"| NextAPI
    Agent -->|"Spawns Games & Zips Saves"| LocalGames

    NextAPI -->|"Prisma ORM Queries"| Pooler
    Pooler --> Postgres
    NextAPI -->|"REST API (Service Role Key)"| Storage
```

### How to Explain VORTEX in 30 Seconds
1. **The Web App (Vercel + Next.js)** is a cloud hub where users sign in, manage their unified game library, add friends, chat, and press **Play** or **Update** from any device.
2. **The Cloud Backend (Supabase)** stores all user accounts, libraries, friendships, messages, and job queues in **PostgreSQL**, while game save `.zip` archives live in a private **Supabase Storage** bucket.
3. **The Desktop Companion (`vortex-companion.cjs`)** is a tiny standalone Node.js agent users run on their own PCs. Because browsers cannot touch local hard drives for security reasons, the Companion polls VORTEX over HTTPS every 2 seconds to report installed games, sync save folders before/after play, and launch games locally on that PC.

---

## 2. Low-Level Architecture

This diagram maps the internal modules inside `src/`, `companion/`, `scripts/`, and `prisma/`.

```mermaid
flowchart LR
    subgraph Frontend["Frontend Layer (src/components)"]
        Shell["VortexShell & AuthScreen"]
        Dash["VortexDashboard (Library, Launch Bar, Hero)"]
        AddModal["AddGameModal & GameDetailModal"]
        DevView["DevicesView (OS Pairing Guide & Launchers)"]
        SaveView["CloudSavesView & AccountsView"]
        SocialView["FriendsView & ChatsView"]
    end

    subgraph API["Next.js Route Handlers (src/app/api)"]
        AuthAPI["/api/auth/* (register, login, logout, me)"]
        GameAPI["/api/games/* (CRUD, launch, update) & /api/jobs"]
        DevAPI["/api/devices/* & /api/system/*"]
        CompAPI["/api/companion/* (heartbeat, jobs, browse, library)"]
        SaveAPI["/api/saves/* (upload, list, download, delete)"]
        SocAPI["/api/friends/*, /api/chats/*, /api/accounts/*"]
    end

    subgraph Lib["Core Domain & Infrastructure (src/lib)"]
        AuthLib["auth.ts (bcryptjs + jose JWT + Bearer Tokens)"]
        PrismaLib["prisma.ts (Prisma Client Singleton)"]
        StorageLib["storage.ts (Supabase Storage REST + Local Fallback)"]
        SetupLib["companion-setup.ts (OS Guides + .bat/.command/.sh)"]
        CtxLib["request-context.ts (Mobile & Localhost Detection)"]
        LaunchLib["launcher.ts & catalog.ts & chat-links.ts"]
    end

    subgraph BuildPipe["Build & Agent Pipeline"]
        AgentSrc["companion/vortex-agent.ts"]
        BuildScript["scripts/build-companion.mjs (esbuild)"]
        Bundle["public/vortex-companion.cjs (120 KB CJS)"]
    end

    subgraph Persistence["Data & Storage"]
        DB[("PostgreSQL via Prisma")]
        Bucket[("Supabase Storage: cloud-saves")]
    end

    Shell --> AuthAPI
    Dash --> GameAPI
    AddModal --> DevAPI
    AddModal --> SetupLib
    DevView --> DevAPI
    DevView --> SetupLib
    SaveView --> SaveAPI
    SocialView --> SocAPI

    AuthAPI --> AuthLib
    GameAPI --> AuthLib
    GameAPI --> CtxLib
    GameAPI --> LaunchLib
    DevAPI --> AuthLib
    DevAPI --> LaunchLib
    CompAPI --> AuthLib
    SaveAPI --> AuthLib
    SaveAPI --> StorageLib
    SocAPI --> AuthLib

    AuthLib --> PrismaLib
    GameAPI --> PrismaLib
    DevAPI --> PrismaLib
    CompAPI --> PrismaLib
    SaveAPI --> PrismaLib
    SocAPI --> PrismaLib

    PrismaLib --> DB
    StorageLib --> Bucket

    AgentSrc --> BuildScript
    BuildScript --> Bundle
```

### API Surface Summary

| Route Group | Auth Mechanism | Responsibility |
| :--- | :--- | :--- |
| `/api/auth/*` | Public / JWT Cookie | Account registration, login, logout, session lookup + summary counts |
| `/api/games/*`, `/api/jobs` | JWT Cookie | Game CRUD, queueing remote launches, mobile-to-PC update requests, job logs |
| `/api/devices/*` | JWT Cookie | Pair/unpair PCs, view scanned apps, remote directory browsing via `BrowseRequest` |
| `/api/companion/*` | `Bearer vx_dev_...` | 2-second PC heartbeat, job status updates, remote folder browse responses, library sync |
| `/api/saves/*` | JWT Cookie / Bearer | Upload save `.zip` archives, SHA-256 verification, download/restore, delete |
| `/api/friends/*`, `/api/chats/*` | JWT Cookie | Case-insensitive player search, friend requests, direct messages & saved notes |
| `/api/accounts/*` | JWT Cookie | Linked gaming platform handles (Steam, Epic, Roblox, Minecraft, Riot, etc.) |
| `/api/system/*` | Localhost Only | Direct local app scan & file browsing when running VORTEX locally on `localhost` |

---

## 3. Core Runtime Flows

### Flow A — Zero-Clone Device Pairing (Public Users)

```mermaid
sequenceDiagram
    actor User
    participant Browser as VORTEX Web UI (Vercel)
    participant API as Next.js API
    participant DB as Supabase Postgres
    participant CDN as Vercel Static CDN
    participant PC as User PC Terminal

    User->>Browser: Enter PC Name + OS, click "Generate Pairing Command"
    Browser->>API: POST /api/devices
    API->>DB: Create Device row with random vx_dev_... token
    API-->>Browser: Return pairingToken (shown once)
    Browser-->>User: Show OS-specific Terminal guide + 1-line command / .bat/.sh launcher

    User->>PC: Paste command in PowerShell/Terminal (or double-click launcher)
    PC->>CDN: GET /vortex-companion.cjs
    CDN-->>PC: 120 KB standalone Node.js bundle
    PC->>PC: Save ~/.vortex-agent.json & scan installed games/launchers
    PC->>API: POST /api/companion/heartbeat (Bearer token + detectedApps)
    API->>DB: Set Device.status = ONLINE & store detectedAppsJson
    API-->>PC: 200 OK (queued jobs & browse requests)
    Browser->>API: Refresh devices list
    Browser-->>User: PC appears ONLINE with scanned games!
```

### Flow B — Remote Game Launch & Cloud Save Sync

```mermaid
sequenceDiagram
    actor User
    participant Browser as VORTEX Dashboard
    participant API as Next.js API
    participant DB as Supabase Postgres
    participant Storage as Supabase Storage
    participant Agent as VORTEX Companion (User PC)

    User->>Browser: Select Target PC & click "Play"
    Browser->>API: POST /api/games/[id]/launch
    API->>DB: Create LaunchJob (status: QUEUED) & increment launchCount
    API-->>Browser: Job queued confirmation

    loop Every 2 seconds
        Agent->>API: POST /api/companion/heartbeat
        API->>DB: Query QUEUED LaunchJobs for this Device
        API-->>Agent: Return LaunchJob + latest CloudSave metadata
    end

    opt Auto-Sync Saves Enabled & Cloud Save Exists
        Agent->>API: GET /api/saves/[id]/download
        API->>Storage: Fetch save .zip from cloud-saves bucket
        Storage-->>API: Binary archive
        API-->>Agent: Stream .zip
        Agent->>Agent: Extract archive into local savePath
    end

    Agent->>API: PATCH /api/companion/jobs/[id] (status: RUNNING)
    Agent->>Agent: Spawn game executable / URI & track playtime
    Note over Agent: User plays game and closes it

    opt Auto-Sync Saves Enabled
        Agent->>Agent: Zip local savePath folder (adm-zip)
        Agent->>API: POST /api/saves (multipart upload)
        API->>Storage: Upload .zip to userId/gameId/timestamp-name.zip
        API->>DB: Record CloudSave metadata + SHA-256 checksum
    end

    Agent->>API: PATCH /api/companion/jobs/[id] (status: COMPLETED + playtimeMinutes)
    API->>DB: Update Game.playtimeMinutes & LaunchJob.endedAt
```

---

## 4. Database Schema (ERD)

Defined in [prisma/schema.prisma](../prisma/schema.prisma) and synced to Supabase PostgreSQL via Prisma (`DATABASE_URL` transaction pooler for runtime + `DIRECT_URL` session pooler for schema pushes).

```mermaid
erDiagram
    USER ||--o{ GAME : owns
    USER ||--o{ LINKED_ACCOUNT : links
    USER ||--o{ DEVICE : pairs
    USER ||--o{ CLOUD_SAVE : uploads
    USER ||--o{ LAUNCH_JOB : triggers
    USER ||--o{ FRIENDSHIP : sends_or_receives
    USER ||--o{ CHAT_MESSAGE : sends_or_receives

    LINKED_ACCOUNT ||--o{ GAME : attaches_to
    GAME ||--o{ CLOUD_SAVE : versions
    GAME ||--o{ LAUNCH_JOB : runs_as
    GAME ||--o{ DEVICE_GAME_CONFIG : overrides_per_pc

    DEVICE ||--o{ DEVICE_GAME_CONFIG : configures
    DEVICE ||--o{ CLOUD_SAVE : uploaded_from
    DEVICE ||--o{ LAUNCH_JOB : executes
    DEVICE ||--o{ BROWSE_REQUEST : serves

    USER {
        string id PK
        string username UK
        string email UK
        string passwordHash
        string displayName
        string avatarColor
    }
    GAME {
        string id PK
        string userId FK
        string title
        string category
        string platform
        string launchUri
        string executablePath
        string savePath
        boolean autoSyncSaves
        int playtimeMinutes
        string updateStatus
    }
    DEVICE {
        string id PK
        string userId FK
        string name
        string platform
        string pairingToken UK
        string status
        string detectedAppsJson
        datetime lastSeenAt
    }
    CLOUD_SAVE {
        string id PK
        string userId FK
        string gameId FK
        string storagePath
        int sizeBytes
        string checksum
    }
    LAUNCH_JOB {
        string id PK
        string userId FK
        string gameId FK
        string deviceId FK
        string mode
        string status
    }
    BROWSE_REQUEST {
        string id PK
        string deviceId FK
        string dir
        string status
    }
    LINKED_ACCOUNT {
        string id PK
        string userId FK
        string platform
        string handle
    }
    DEVICE_GAME_CONFIG {
        string id PK
        string deviceId FK
        string gameId FK
        string executablePath
        string savePath
    }
    FRIENDSHIP {
        string id PK
        string requesterId FK
        string addresseeId FK
        string status
    }
    CHAT_MESSAGE {
        string id PK
        string senderId FK
        string recipientId FK
        string content
        datetime readAt
    }
```

---

## 5. Security & Design Decisions

| Area | Design Choice | Why |
| :--- | :--- | :--- |
| **User Authentication** | `bcryptjs` password hashing + `jose` HS256 JWT stored in an `HttpOnly`, `SameSite=Lax`, `Secure` (prod) cookie (`vortex_session`) | Prevents XSS JavaScript from reading session tokens while keeping auth stateless on serverless Vercel functions. |
| **Companion Auth** | Per-device `vx_dev_<48-hex>` Bearer token generated with `crypto.randomBytes(24)` | Compromising or unpairing one PC revokes only that device's token without affecting the user's main account or other PCs. |
| **Cloud Save Storage** | Private Supabase Storage bucket (`cloud-saves`) proxied through authenticated Next.js routes | Users can only download or delete saves matching their own `userId`; SHA-256 checksums verify archive integrity. Falls back cleanly to local `storage/saves/` if Supabase Storage env vars aren't configured. |
| **Zero-Clone Companion Delivery** | `scripts/build-companion.mjs` uses `esbuild` during `npm run build` to bundle `companion/vortex-agent.ts` + `adm-zip` into `public/vortex-companion.cjs` | Public users only need Node.js—no Git, no cloning, no `npm install`. Served directly from Vercel's CDN. |
| **Context Awareness** | `src/lib/request-context.ts` inspects `User-Agent`, `Host`, and `x-forwarded-for` | Automatically disables direct game launching on mobile browsers (offering **Update Game** queueing instead) and blocks local server filesystem routes (`/api/system/*`) whenever deployed publicly. |
| **Database Connection Strategy** | Supabase PgBouncer Transaction Pooler (`:6543?pgbouncer=true`) for `DATABASE_URL` + Session Pooler (`:5432`) for `DIRECT_URL` | Prevents serverless Vercel functions from exhausting PostgreSQL connection limits while letting Prisma run DDL migrations reliably. |
