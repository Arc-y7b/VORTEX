#!/usr/bin/env tsx
/**
 * VORTEX Desktop Companion Agent
 *
 * Runs on any Windows, macOS, or Linux computer so VORTEX sees THAT computer's
 * own installed games/apps, lets you browse THAT computer's folders, syncs
 * Cloud Saves, and launches games directly on that machine.
 *
 * Usage:
 *   npm run companion -- --server http://<SERVER_IP>:3000 --token vx_dev_xxx
 */

import AdmZip from "adm-zip";
import { spawn } from "child_process";
import fs from "fs";
import fsp from "fs/promises";
import os from "os";
import path from "path";

interface AgentConfig {
  server: string;
  token: string;
}

interface DetectedProgram {
  id: string;
  name: string;
  location: string;
  executablePath: string;
  launchArgs: string | null;
  category: "GAME" | "LAUNCHER";
  platform: string;
  isGameHint: boolean;
  source: string;
}

interface CompanionJob {
  id: string;
  mode?: string;
  syncSavesBefore: boolean;
  game: {
    id: string;
    title: string;
    category: string;
    platform: string;
    launchUri: string | null;
    executablePath: string | null;
    launchArgs: string | null;
    savePath: string | null;
    autoSyncSaves: boolean;
  };
  linkedAccount: {
    platform: string;
    accountLabel: string;
    handle: string;
    profileId: string | null;
    launchFlagTemplate: string | null;
  } | null;
  latestSave: {
    id: string;
    fileName: string;
    checksum: string;
    createdAt: string;
  } | null;
}

interface CompanionBrowseReq {
  id: string;
  dir: string | null;
  showHidden: boolean;
}

const CONFIG_FILE = path.join(os.homedir(), ".vortex-agent.json");
const POLL_INTERVAL_MS = 2000;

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

const EXECUTABLE_EXTS = new Set([
  ".exe",
  ".appimage",
  ".sh",
  ".desktop",
  ".bat",
  ".cmd",
  ".bin",
  ".run",
  ".x86_64",
  ".app",
  ".lnk",
]);

function getPlatformTag(): "WINDOWS" | "MACOS" | "LINUX" | "UNKNOWN" {
  switch (process.platform) {
    case "win32":
      return "WINDOWS";
    case "darwin":
      return "MACOS";
    case "linux":
      return "LINUX";
    default:
      return "UNKNOWN";
  }
}

function expandPath(raw: string): string {
  let result = raw.trim();
  if (result.startsWith("~/") || result === "~") {
    result = path.join(os.homedir(), result.slice(1));
  }
  result = result.replace(/%([^%]+)%/g, (_m, envKey: string) => {
    return process.env[envKey] || `%${envKey}%`;
  });
  result = result.replace(/\$([A-Z_][A-Z0-9_]*)/g, (_m, envKey: string) => {
    return process.env[envKey] || `$${envKey}`;
  });
  return result;
}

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

function parseExecLine(rawExec: string) {
  const cleaned = rawExec.replace(/%[fFuUdDnNickvm]/g, "").trim();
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

  let location = executablePath;
  if (executablePath.includes("flatpak") && args.includes("run")) {
    const appId = args.find((a) => a.includes(".") && !a.startsWith("-"));
    if (appId) location = appId;
  }

  return { location, executablePath, launchArgs };
}

async function scanInstalledPrograms(): Promise<DetectedProgram[]> {
  const platform = getPlatformTag();
  const home = os.homedir();

  if (platform === "LINUX") {
    const dirs = [
      { dir: "/usr/share/applications", source: "System" },
      { dir: "/usr/local/share/applications", source: "Local" },
      { dir: path.join(home, ".local/share/applications"), source: "User" },
      { dir: "/var/lib/flatpak/exports/share/applications", source: "Flatpak" },
      {
        dir: path.join(home, ".local/share/flatpak/exports/share/applications"),
        source: "Flatpak",
      },
    ];
    const byKey = new Map<string, DetectedProgram>();

    for (const { dir, source } of dirs) {
      let entries: string[];
      try {
        entries = await fsp.readdir(dir);
      } catch {
        continue;
      }
      for (const file of entries) {
        if (!file.endsWith(".desktop")) continue;
        try {
          const content = await fsp.readFile(path.join(dir, file), "utf-8");
          const m = content.match(/\[Desktop Entry\]([\s\S]*?)(?:\n\[|$)/);
          if (!m) continue;
          const section = m[1];
          const get = (k: string) => {
            const r = section.match(new RegExp(`^${k}=(.*)$`, "m"));
            return r ? r[1].trim() : null;
          };
          if (get("Type") && get("Type") !== "Application") continue;
          if (get("NoDisplay") === "true" || get("Hidden") === "true") continue;
          const name = get("Name");
          const execRaw = get("Exec");
          if (!name || !execRaw) continue;

          const parsed = parseExecLine(execRaw);
          const lower = name.toLowerCase();
          const categories = (get("Categories") || "").toLowerCase();
          const isLauncher = LAUNCHER_KEYWORDS.some((k) => lower.includes(k));
          const isGameHint =
            categories.includes("game") || isLauncher || lower.includes("game");

          const key = `${lower}::${parsed.location.toLowerCase()}`;
          if (!byKey.has(key)) {
            byKey.set(key, {
              id: `${source}:${file}`,
              name,
              location: parsed.location,
              executablePath: parsed.executablePath,
              launchArgs: parsed.launchArgs,
              category: isLauncher ? "LAUNCHER" : "GAME",
              platform: inferPlatform(name, parsed.executablePath),
              isGameHint,
              source,
            });
          }
        } catch {
          // ignore
        }
      }
    }
    return Array.from(byKey.values()).sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
    );
  }

  if (platform === "MACOS") {
    const dirs = ["/Applications", path.join(home, "Applications")];
    const results: DetectedProgram[] = [];
    for (const dir of dirs) {
      let entries: string[];
      try {
        entries = await fsp.readdir(dir);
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
    return results.sort((a, b) => a.name.localeCompare(b.name));
  }

  if (platform === "WINDOWS") {
    const candidates = [
      "C:\\Program Files",
      "C:\\Program Files (x86)",
      path.join(home, "AppData", "Local"),
    ];
    const results: DetectedProgram[] = [];
    for (const base of candidates) {
      let dirs: string[];
      try {
        dirs = await fsp.readdir(base);
      } catch {
        continue;
      }
      for (const d of dirs.slice(0, 100)) {
        const folder = path.join(base, d);
        try {
          const files = await fsp.readdir(folder);
          const exe = files.find((f) => f.toLowerCase().endsWith(".exe"));
          if (!exe) continue;
          const fullPath = path.join(folder, exe);
          const isLauncher = LAUNCHER_KEYWORDS.some((k) =>
            d.toLowerCase().includes(k)
          );
          results.push({
            id: fullPath,
            name: d,
            location: fullPath,
            executablePath: fullPath,
            launchArgs: null,
            category: isLauncher ? "LAUNCHER" : "GAME",
            platform: inferPlatform(d, fullPath),
            isGameHint: isLauncher,
            source: "Program Files",
          });
        } catch {
          // ignore
        }
      }
    }
    return results.sort((a, b) => a.name.localeCompare(b.name));
  }

  return [];
}

async function handleBrowseRequest(
  config: AgentConfig,
  reqItem: CompanionBrowseReq
) {
  const homeDir = os.homedir();
  const targetDir = path.resolve(
    reqItem.dir && reqItem.dir.trim().length > 0 ? reqItem.dir : homeDir
  );

  try {
    const stat = await fsp.stat(targetDir);
    if (!stat.isDirectory()) {
      throw new Error("Path is not a folder");
    }

    const dirEntries = await fsp.readdir(targetDir, { withFileTypes: true });
    const entries = [];
    for (const d of dirEntries) {
      if (!reqItem.showHidden && d.name.startsWith(".")) continue;
      const fullPath = path.join(targetDir, d.name);
      try {
        const s = await fsp.stat(fullPath);
        const isDirectory = s.isDirectory();
        const ext = path.extname(d.name).toLowerCase();
        const hasExecBit = !isDirectory && (s.mode & 0o111) !== 0;
        const isExecutable =
          !isDirectory && (hasExecBit || EXECUTABLE_EXTS.has(ext));
        entries.push({
          name: d.name,
          fullPath,
          isDirectory,
          isExecutable,
          sizeBytes: isDirectory ? 0 : s.size,
          ext,
        });
      } catch {
        // skip
      }
    }

    entries.sort((a, b) => {
      if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
      return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
    });

    const parentDir = path.dirname(targetDir);
    const quickPlaces: Array<{ label: string; path: string }> = [
      { label: "Home", path: homeDir },
    ];
    for (const place of [
      { label: "Desktop", path: path.join(homeDir, "Desktop") },
      { label: "Downloads", path: path.join(homeDir, "Downloads") },
      { label: "Games", path: path.join(homeDir, "Games") },
      { label: "Program Files", path: "C:\\Program Files" },
      { label: "Applications", path: "/Applications" },
      { label: "Applications", path: "/usr/share/applications" },
    ]) {
      try {
        const s = await fsp.stat(place.path);
        if (s.isDirectory()) quickPlaces.push(place);
      } catch {
        // skip
      }
    }

    await fetch(`${config.server}/api/companion/browse/${reqItem.id}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.token}`,
      },
      body: JSON.stringify({
        data: {
          currentDir: targetDir,
          parentDir: parentDir !== targetDir ? parentDir : null,
          homeDir,
          quickPlaces,
          entries,
        },
      }),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Cannot open folder";
    await fetch(`${config.server}/api/companion/browse/${reqItem.id}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.token}`,
      },
      body: JSON.stringify({ error: message }),
    }).catch(() => {});
  }
}

function parseConfig(): AgentConfig {
  const args = process.argv.slice(2);
  let server = process.env.VORTEX_SERVER || "";
  let token = process.env.VORTEX_TOKEN || "";

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--server" && args[i + 1]) {
      server = args[++i];
    } else if (args[i] === "--token" && args[i + 1]) {
      token = args[++i];
    }
  }

  if ((!server || !token) && fs.existsSync(CONFIG_FILE)) {
    try {
      const saved = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf-8"));
      server = server || saved.server;
      token = token || saved.token;
    } catch {
      // ignore corrupted config
    }
  }

  if (!server) server = "http://localhost:3000";

  if (!token) {
    console.error(
      "\n[VORTEX] Missing pairing token.\n" +
        "Open VORTEX -> Devices -> Pair a New PC, then run:\n" +
        "  npm run companion -- --server http://localhost:3000 --token <YOUR_TOKEN>\n"
    );
    process.exit(1);
  }

  const normalized: AgentConfig = {
    server: server.replace(/\/+$/, ""),
    token,
  };

  try {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(normalized, null, 2), {
      mode: 0o600,
    });
  } catch {
    // non-fatal
  }

  return normalized;
}

async function reportJob(
  config: AgentConfig,
  jobId: string,
  payload: {
    status: "SYNCING_SAVES" | "LAUNCHING" | "RUNNING" | "COMPLETED" | "FAILED";
    message?: string;
    playtimeMinutesDelta?: number;
  }
) {
  await fetch(`${config.server}/api/companion/jobs/${jobId}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.token}`,
    },
    body: JSON.stringify(payload),
  });
}

async function downloadAndRestoreSave(
  config: AgentConfig,
  saveId: string,
  targetSavePath: string
) {
  const expanded = expandPath(targetSavePath);
  const res = await fetch(`${config.server}/api/saves/${saveId}/download`, {
    headers: { Authorization: `Bearer ${config.token}` },
  });
  if (!res.ok) throw new Error(`Save download failed (${res.status})`);

  const buffer = Buffer.from(await res.arrayBuffer());
  fs.mkdirSync(expanded, { recursive: true });
  const zip = new AdmZip(buffer);
  zip.extractAllTo(expanded, true);
  console.log(`[VORTEX] Restored cloud save ${saveId} -> ${expanded}`);
}

async function packAndUploadSave(
  config: AgentConfig,
  gameId: string,
  gameTitle: string,
  sourceSavePath: string
) {
  const expanded = expandPath(sourceSavePath);
  if (!fs.existsSync(expanded)) return false;

  const zip = new AdmZip();
  const stat = fs.statSync(expanded);
  if (stat.isDirectory()) zip.addLocalFolder(expanded);
  else zip.addLocalFile(expanded);

  const zipBuffer = zip.toBuffer();
  const form = new FormData();
  const blob = new Blob([new Uint8Array(zipBuffer)], {
    type: "application/zip",
  });
  const safeName = `${gameTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-autosync.zip`;
  form.append("file", blob, safeName);
  form.append("gameId", gameId);
  form.append("label", `Auto-sync from ${os.hostname()}`);

  const res = await fetch(`${config.server}/api/saves`, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.token}` },
    body: form,
  });

  return res.ok;
}

function buildArgs(job: CompanionJob): string[] {
  const parts: string[] = [];
  if (job.game.launchArgs) {
    parts.push(...job.game.launchArgs.split(/\s+/).filter(Boolean));
  }
  if (job.linkedAccount?.launchFlagTemplate) {
    const interpolated = job.linkedAccount.launchFlagTemplate
      .replace(/\{\{handle\}\}/g, job.linkedAccount.handle)
      .replace(/\{\{profileId\}\}/g, job.linkedAccount.profileId || "");
    parts.push(...interpolated.split(/\s+/).filter(Boolean));
  }
  return parts;
}

function openUriWithOs(uri: string) {
  const platform = getPlatformTag();
  if (platform === "WINDOWS") {
    return spawn("cmd", ["/c", "start", "", uri], {
      detached: true,
      stdio: "ignore",
    });
  }
  if (platform === "MACOS") {
    return spawn("open", [uri], { detached: true, stdio: "ignore" });
  }
  return spawn("xdg-open", [uri], { detached: true, stdio: "ignore" });
}

async function executeJob(config: AgentConfig, job: CompanionJob) {
  console.log(`\n[VORTEX] ${job.mode === "UPDATE" ? "Update" : "Launch"} job for "${job.game.title}" (${job.id})`);
  try {
    if (job.mode === "UPDATE") {
      await reportJob(config, job.id, {
        status: "LAUNCHING",
        message: `Updating ${job.game.title} on ${os.hostname()}...`,
      });
      const steamId = job.game.launchUri?.match(/steam:\/\/rungameid\/(\d+)/i)?.[1];
      if (steamId) {
        const child = openUriWithOs(`steam://validate/${steamId}`);
        child.unref();
      }
      await reportJob(config, job.id, {
        status: "COMPLETED",
        message: steamId
          ? `Triggered Steam update on ${os.hostname()}`
          : `Update check completed on ${os.hostname()}`,
      });
      return;
    }

    if (job.syncSavesBefore && job.latestSave && job.game.savePath) {
      await reportJob(config, job.id, {
        status: "SYNCING_SAVES",
        message: `Downloading latest cloud save (${job.latestSave.fileName})...`,
      });
      await downloadAndRestoreSave(config, job.latestSave.id, job.game.savePath);
    }

    await reportJob(config, job.id, {
      status: "LAUNCHING",
      message: `Launching ${job.game.title}${
        job.linkedAccount ? ` (${job.linkedAccount.handle})` : ""
      }...`,
    });

    const expandedExe = job.game.executablePath
      ? expandPath(job.game.executablePath)
      : null;

    const startTime = Date.now();

    if (expandedExe && fs.existsSync(expandedExe)) {
      const extraArgs = buildArgs(job);
      const child = spawn(expandedExe, extraArgs, { stdio: "ignore" });

      await reportJob(config, job.id, {
        status: "RUNNING",
        message: `Running ${job.game.title} on ${os.hostname()}`,
      });

      await new Promise<void>((resolve, reject) => {
        child.on("error", reject);
        child.on("exit", () => resolve());
      });

      const elapsedMinutes = Math.max(
        1,
        Math.round((Date.now() - startTime) / 60_000)
      );

      if (job.game.autoSyncSaves && job.game.savePath) {
        await reportJob(config, job.id, {
          status: "SYNCING_SAVES",
          message: "Uploading updated saves to VORTEX Cloud...",
        });
        await packAndUploadSave(
          config,
          job.game.id,
          job.game.title,
          job.game.savePath
        );
      }

      await reportJob(config, job.id, {
        status: "COMPLETED",
        message: `Session finished (${elapsedMinutes} min synced)`,
        playtimeMinutesDelta: elapsedMinutes,
      });
    } else if (job.game.launchUri) {
      const child = openUriWithOs(job.game.launchUri);
      child.unref();

      await reportJob(config, job.id, {
        status: "COMPLETED",
        message: `Dispatched ${job.game.launchUri} on ${os.hostname()}`,
        playtimeMinutesDelta: 1,
      });
    } else {
      throw new Error(
        "Neither a local executable nor a launch URI is configured for this game."
      );
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Launch failed";
    console.error(`[VORTEX] Job ${job.id} failed:`, msg);
    await reportJob(config, job.id, {
      status: "FAILED",
      message: msg,
    }).catch(() => {});
  }
}

async function main() {
  const config = parseConfig();
  const platform = getPlatformTag();
  const hostname = os.hostname();
  let detectedApps = await scanInstalledPrograms();

  console.log("========================================");
  console.log("  VORTEX Desktop Companion Agent");
  console.log("========================================");
  console.log(`Server   : ${config.server}`);
  console.log(`Host     : ${hostname} (${platform})`);
  console.log(`Scanned  : ${detectedApps.length} installed programs on this PC`);
  console.log("Listening for remote launches & file browser requests...\n");

  const activeJobs = new Set<string>();
  const activeBrowse = new Set<string>();
  let tickCount = 0;

  async function tick() {
    tickCount++;
    // Rescan local programs every 2 minutes
    if (tickCount % 60 === 0) {
      detectedApps = await scanInstalledPrograms();
    }

    try {
      const res = await fetch(`${config.server}/api/companion/heartbeat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.token}`,
        },
        body: JSON.stringify({
          platform,
          hostname,
          status: activeJobs.size > 0 ? "IN_GAME" : "ONLINE",
          detectedApps,
        }),
      });

      if (!res.ok) {
        console.error(`[VORTEX] Heartbeat rejected (${res.status}). Check token.`);
        return;
      }

      const data = (await res.json()) as {
        jobs?: CompanionJob[];
        browseRequests?: CompanionBrowseReq[];
      };

      for (const job of data.jobs || []) {
        if (activeJobs.has(job.id)) continue;
        activeJobs.add(job.id);
        executeJob(config, job).finally(() => activeJobs.delete(job.id));
      }

      for (const br of data.browseRequests || []) {
        if (activeBrowse.has(br.id)) continue;
        activeBrowse.add(br.id);
        handleBrowseRequest(config, br).finally(() => activeBrowse.delete(br.id));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[VORTEX] Heartbeat error: ${msg}`);
    }
  }

  await tick();
  setInterval(tick, POLL_INTERVAL_MS);
}

main();
