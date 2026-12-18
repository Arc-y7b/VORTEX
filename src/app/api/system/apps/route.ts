import { NextResponse } from "next/server";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { getSessionUser } from "@/lib/auth";
import { getClientContext } from "@/lib/request-context";

export interface DetectedProgram {
  id: string;
  name: string;
  location: string;
  executablePath: string;
  launchUri?: string | null;
  launchArgs: string | null;
  category: "GAME" | "LAUNCHER";
  platform: string;
  isGameHint: boolean;
  source: string;
}

const LAUNCHER_KEYWORDS = [
  "steam",
  "epic",
  "heroic",
  "lutris",
  "bottles",
  "prism",
  "minecraft launcher",
  "riot",
  "battle.net",
  "gog",
  "itch",
  "ea app",
  "ubisoft",
  "sober",
  "vinegar",
  "playnite",
];

function inferPlatform(name: string, exec: string): string {
  const hay = `${name} ${exec}`.toLowerCase();
  if (hay.includes("roblox") || hay.includes("sober") || hay.includes("vinegar"))
    return "ROBLOX";
  if (hay.includes("minecraft") || hay.includes("prism")) return "MINECRAFT";
  if (hay.includes("epic") || hay.includes("heroic") || hay.includes("fortnite"))
    return "EPIC";
  if (hay.includes("steam")) return "STEAM";
  if (hay.includes("riot") || hay.includes("valorant")) return "RIOT";
  if (hay.includes("battle.net") || hay.includes("blizzard")) return "BATTLENET";
  if (hay.includes("gog")) return "GOG";
  if (hay.includes("ubisoft")) return "UBISOFT";
  return "CUSTOM";
}

function parseExecLine(rawExec: string): {
  location: string;
  executablePath: string;
  launchArgs: string | null;
  launchUri: string | null;
} {
  // Strip freedesktop field codes (%u, %U, %f, %F, %i, %c, %k, etc.)
  const cleaned = rawExec
    .replace(/%[fFuUdDnNickvm]/g, "")
    .trim();

  // Remove env wrapper if present (e.g. "env FOO=bar /usr/bin/app")
  const tokens: string[] = [];
  let current = "";
  let inQuote: '"' | "'" | null = null;
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inQuote) {
      if (ch === inQuote) inQuote = null;
      else current += ch;
    } else if (ch === '"' || ch === "'") {
      inQuote = ch;
    } else if (/\s/.test(ch)) {
      if (current) {
        tokens.push(current);
        current = "";
      }
    } else {
      current += ch;
    }
  }
  if (current) tokens.push(current);

  let idx = 0;
  if (tokens[0] === "env") {
    idx = 1;
    while (idx < tokens.length && tokens[idx].includes("=")) idx++;
  }
  const executablePath = tokens[idx] || cleaned;
  const args = tokens.slice(idx + 1);
  const launchArgs = args.length > 0 ? args.join(" ") : null;

  // Extract universal cross-device launch URI if present (e.g. steam://rungameid/945360)
  const uriToken = args.find((a) => /^[a-z][a-z0-9+.-]*:\/\//i.test(a)) || null;

  // Compact location display similar to Steam
  let location = uriToken || executablePath;
  if (!uriToken && executablePath.includes("flatpak") && args.includes("run")) {
    const appId = args.find((a) => a.includes(".") && !a.startsWith("-"));
    if (appId) location = appId;
  }

  return { location, executablePath, launchArgs, launchUri: uriToken };
}

async function scanLinuxDesktopApps(): Promise<DetectedProgram[]> {
  const home = os.homedir();
  const dirs = [
    { dir: "/usr/share/applications", source: "System" },
    { dir: "/usr/local/share/applications", source: "Local" },
    { dir: path.join(home, ".local/share/applications"), source: "User" },
    {
      dir: "/var/lib/flatpak/exports/share/applications",
      source: "Flatpak",
    },
    {
      dir: path.join(home, ".local/share/flatpak/exports/share/applications"),
      source: "Flatpak",
    },
  ];

  const byKey = new Map<string, DetectedProgram>();

  for (const { dir, source } of dirs) {
    let entries: string[];
    try {
      entries = await fs.readdir(dir);
    } catch {
      continue;
    }

    for (const file of entries) {
      if (!file.endsWith(".desktop")) continue;
      const fullPath = path.join(dir, file);
      try {
        const content = await fs.readFile(fullPath, "utf-8");
        const entrySectionMatch = content.match(
          /\[Desktop Entry\]([\s\S]*?)(?:\n\[|$)/
        );
        if (!entrySectionMatch) continue;
        const section = entrySectionMatch[1];

        const getField = (key: string) => {
          const m = section.match(new RegExp(`^${key}=(.*)$`, "m"));
          return m ? m[1].trim() : null;
        };

        const type = getField("Type");
        const noDisplay = getField("NoDisplay");
        const hidden = getField("Hidden");
        if (type && type !== "Application") continue;
        if (noDisplay === "true" || hidden === "true") continue;

        const name = getField("Name");
        const execRaw = getField("Exec");
        if (!name || !execRaw) continue;

        const categories = (getField("Categories") || "").toLowerCase();
        const parsed = parseExecLine(execRaw);
        const lowerName = name.toLowerCase();
        const isLauncher = LAUNCHER_KEYWORDS.some((k) => lowerName.includes(k));
        const isGameHint =
          categories.includes("game") ||
          isLauncher ||
          lowerName.includes("game");

        const dedupeKey = `${lowerName}::${parsed.location.toLowerCase()}`;
        if (!byKey.has(dedupeKey)) {
          byKey.set(dedupeKey, {
            id: `${source}:${file}`,
            name,
            location: parsed.location,
            executablePath: parsed.executablePath,
            launchUri: parsed.launchUri,
            launchArgs: parsed.launchArgs,
            category: isLauncher ? "LAUNCHER" : "GAME",
            platform: inferPlatform(name, parsed.executablePath),
            isGameHint,
            source,
          });
        }
      } catch {
        // skip unreadable desktop files
      }
    }
  }

  return Array.from(byKey.values()).sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
  );
}

const IGNORED_STEAM_TOOLS = [
  "proton",
  "steam linux runtime",
  "steamworks common redistributables",
];

async function scanSteamGames(): Promise<DetectedProgram[]> {
  const home = os.homedir();
  const steamAppsDirs = [
    path.join(home, ".local/share/Steam/steamapps"),
    path.join(home, ".steam/steam/steamapps"),
    path.join(home, "Library/Application Support/Steam/steamapps"),
    "C:\\Program Files (x86)\\Steam\\steamapps",
  ];

  const seenAppIds = new Set<string>();
  const results: DetectedProgram[] = [];

  for (const dir of steamAppsDirs) {
    let files: string[];
    try {
      files = await fs.readdir(dir);
    } catch {
      continue;
    }

    for (const file of files) {
      if (!/^appmanifest_\d+\.acf$/i.test(file)) continue;
      try {
        const content = await fs.readFile(path.join(dir, file), "utf-8");
        const appId = content.match(/"appid"\s+"(\d+)"/i)?.[1];
        const name = content.match(/"name"\s+"([^"]+)"/i)?.[1];
        const installDir = content.match(/"installdir"\s+"([^"]+)"/i)?.[1];
        if (!appId || !name || seenAppIds.has(appId)) continue;

        const lower = name.toLowerCase();
        if (IGNORED_STEAM_TOOLS.some((t) => lower.includes(t))) continue;

        seenAppIds.add(appId);
        const gameFolder = installDir
          ? path.join(dir, "common", installDir)
          : dir;
        results.push({
          id: `steam:${appId}`,
          name,
          location: `steam://rungameid/${appId}`,
          executablePath: gameFolder,
          launchUri: `steam://rungameid/${appId}`,
          launchArgs: null,
          category: "GAME",
          platform: "STEAM",
          isGameHint: true,
          source: "Steam",
        });
      } catch {
        // skip
      }
    }
  }

  return results;
}

async function scanMacApps(): Promise<DetectedProgram[]> {
  const dirs = ["/Applications", path.join(os.homedir(), "Applications")];
  const results: DetectedProgram[] = [];

  for (const dir of dirs) {
    let entries: string[];
    try {
      entries = await fs.readdir(dir);
    } catch {
      continue;
    }
    for (const file of entries) {
      if (!file.endsWith(".app")) continue;
      const name = file.replace(/\.app$/, "");
      const fullPath = path.join(dir, file);
      const isLauncher = LAUNCHER_KEYWORDS.some((k) =>
        name.toLowerCase().includes(k)
      );
      results.push({
        id: fullPath,
        name,
        location: fullPath,
        executablePath: fullPath,
        launchArgs: null,
        category: isLauncher ? "LAUNCHER" : "GAME",
        platform: inferPlatform(name, fullPath),
        isGameHint: isLauncher,
        source: "Applications",
      });
    }
  }

  return results.sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
  );
}

async function scanWindowsApps(): Promise<DetectedProgram[]> {
  const candidates = [
    "C:\\Program Files",
    "C:\\Program Files (x86)",
    path.join(os.homedir(), "AppData", "Local"),
  ];
  const results: DetectedProgram[] = [];
  for (const base of candidates) {
    let dirs: string[];
    try {
      dirs = await fs.readdir(base);
    } catch {
      continue;
    }
    for (const d of dirs.slice(0, 80)) {
      const folder = path.join(base, d);
      try {
        const files = await fs.readdir(folder);
        const exe = files.find((f) => f.toLowerCase().endsWith(".exe"));
        if (!exe) continue;
        const fullPath = path.join(folder, exe);
        const name = d;
        const isLauncher = LAUNCHER_KEYWORDS.some((k) =>
          name.toLowerCase().includes(k)
        );
        results.push({
          id: fullPath,
          name,
          location: fullPath,
          executablePath: fullPath,
          launchArgs: null,
          category: isLauncher ? "LAUNCHER" : "GAME",
          platform: inferPlatform(name, fullPath),
          isGameHint: isLauncher,
          source: "Program Files",
        });
      } catch {
        // skip
      }
    }
  }
  return results.sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
  );
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ctx = await getClientContext();
  if (ctx.isMobile) {
    return NextResponse.json(
      {
        error:
          "Adding or scanning local games is disabled on mobile devices for safety.",
        code: "MOBILE_BLOCKED",
      },
      { status: 403 }
    );
  }

  if (!ctx.isLocalhost) {
    return NextResponse.json(
      {
        error:
          "You are on a different computer than the host server. Pair this computer with the VORTEX Companion to scan its own installed programs.",
        code: "REMOTE_DEVICE_NEEDS_COMPANION",
      },
      { status: 403 }
    );
  }

  let programs: DetectedProgram[] = [];
  if (process.platform === "linux") {
    programs = await scanLinuxDesktopApps();
  } else if (process.platform === "darwin") {
    programs = await scanMacApps();
  } else if (process.platform === "win32") {
    programs = await scanWindowsApps();
  }

  const steamGames = await scanSteamGames();
  const seenNames = new Set(programs.map((p) => p.name.toLowerCase()));
  for (const sg of steamGames) {
    if (!seenNames.has(sg.name.toLowerCase())) {
      programs.push(sg);
    }
  }
  programs.sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
  );

  return NextResponse.json({
    platform: process.platform,
    homeDir: os.homedir(),
    programs,
  });
}
