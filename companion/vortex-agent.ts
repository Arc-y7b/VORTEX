#!/usr/bin/env tsx
/**
 * VORTEX Desktop Companion Agent
 *
 * Runs on your Windows, macOS, or Linux machine to:
 *  1. Keep this device paired & online in your VORTEX web hub
 *  2. Auto-detect installed launchers & games (Roblox, Minecraft, Epic, Steam, etc.)
 *  3. Receive one-click Play commands from VORTEX on any device
 *  4. Automatically download & upload Cloud Save snapshots before/after play
 *
 * Usage:
 *   npm run companion -- --server http://localhost:3000 --token vx_dev_xxx
 */

import AdmZip from "adm-zip";
import { spawn } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";

interface AgentConfig {
  server: string;
  token: string;
}

interface CompanionJob {
  id: string;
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

const CONFIG_FILE = path.join(os.homedir(), ".vortex-agent.json");
const POLL_INTERVAL_MS = 4000;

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

function detectInstalledApps(): string[] {
  const platform = getPlatformTag();
  const candidates: Array<{ name: string; paths: string[] }> = [
    {
      name: "Steam",
      paths:
        platform === "WINDOWS"
          ? ["C:\\Program Files (x86)\\Steam\\steam.exe"]
          : platform === "MACOS"
            ? ["/Applications/Steam.app"]
            : ["/usr/bin/steam", "/usr/games/steam", "~/.steam"],
    },
    {
      name: "Minecraft",
      paths:
        platform === "WINDOWS"
          ? [
              "%APPDATA%\\.minecraft",
              "C:\\XboxGames\\Minecraft Launcher\\Content\\Minecraft.exe",
            ]
          : platform === "MACOS"
            ? ["/Applications/Minecraft.app", "~/Library/Application Support/minecraft"]
            : ["~/.minecraft", "/usr/bin/minecraft-launcher"],
    },
    {
      name: "Epic Games Launcher",
      paths:
        platform === "WINDOWS"
          ? [
              "C:\\Program Files (x86)\\Epic Games\\Launcher\\Portal\\Binaries\\Win32\\EpicGamesLauncher.exe",
            ]
          : platform === "MACOS"
            ? ["/Applications/Epic Games Launcher.app"]
            : ["/usr/bin/heroic", "~/.config/heroic"],
    },
    {
      name: "Roblox",
      paths:
        platform === "WINDOWS"
          ? ["%LOCALAPPDATA%\\Roblox"]
          : platform === "MACOS"
            ? ["/Applications/Roblox.app"]
            : ["~/.var/app/org.vinegarhq.Sober"],
    },
    {
      name: "Riot Client",
      paths:
        platform === "WINDOWS"
          ? ["C:\\Riot Games\\Riot Client\\RiotClientServices.exe"]
          : platform === "MACOS"
            ? ["/Applications/Riot Client.app"]
            : [],
    },
    {
      name: "Battle.net",
      paths:
        platform === "WINDOWS"
          ? ["C:\\Program Files (x86)\\Battle.net\\Battle.net Launcher.exe"]
          : platform === "MACOS"
            ? ["/Applications/Battle.net.app"]
            : [],
    },
  ];

  const found: string[] = [];
  for (const app of candidates) {
    if (app.paths.some((p) => fs.existsSync(expandPath(p)))) {
      found.push(app.name);
    }
  }
  return found;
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

  if (!server) {
    server = "http://localhost:3000";
  }

  if (!token) {
    console.error(
      "\n[VORTEX] Missing pairing token.\n" +
        "Open VORTEX -> Devices -> Pair New Device, then run:\n" +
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
    // non-fatal if home dir is read-only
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
  if (!res.ok) {
    throw new Error(`Save download failed (${res.status})`);
  }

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
  if (!fs.existsSync(expanded)) {
    return false;
  }

  const zip = new AdmZip();
  const stat = fs.statSync(expanded);
  if (stat.isDirectory()) {
    zip.addLocalFolder(expanded);
  } else {
    zip.addLocalFile(expanded);
  }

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

  if (!res.ok) {
    console.warn(`[VORTEX] Save upload failed (${res.status})`);
    return false;
  }
  console.log(`[VORTEX] Uploaded cloud save snapshot for ${gameTitle}`);
  return true;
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
  console.log(`\n[VORTEX] Received launch job for "${job.game.title}" (${job.id})`);

  try {
    // Step 1: Sync latest cloud save down before launching
    if (job.syncSavesBefore && job.latestSave && job.game.savePath) {
      await reportJob(config, job.id, {
        status: "SYNCING_SAVES",
        message: `Downloading latest cloud save (${job.latestSave.fileName})...`,
      });
      await downloadAndRestoreSave(
        config,
        job.latestSave.id,
        job.game.savePath
      );
    }

    // Step 2: Launch executable if present locally, otherwise OS protocol URI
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
      console.log(`[VORTEX] Spawning local executable: ${expandedExe} ${extraArgs.join(" ")}`);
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
      console.log(`[VORTEX] Completed "${job.game.title}" (${elapsedMinutes}m)`);
    } else if (job.game.launchUri) {
      console.log(`[VORTEX] Opening protocol URI: ${job.game.launchUri}`);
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
  const detectedApps = detectInstalledApps();

  console.log("========================================");
  console.log("  VORTEX Desktop Companion Agent");
  console.log("========================================");
  console.log(`Server   : ${config.server}`);
  console.log(`Host     : ${hostname} (${platform})`);
  console.log(
    `Detected : ${detectedApps.length > 0 ? detectedApps.join(", ") : "None yet"}`
  );
  console.log("Listening for remote & one-click launches...\n");

  const activeJobs = new Set<string>();

  async function tick() {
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
        device: { name: string; owner: string };
        jobs: CompanionJob[];
      };

      for (const job of data.jobs || []) {
        if (activeJobs.has(job.id)) continue;
        activeJobs.add(job.id);
        executeJob(config, job).finally(() => {
          activeJobs.delete(job.id);
        });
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
