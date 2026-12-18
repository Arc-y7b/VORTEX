import { spawn, type ChildProcess } from "child_process";
import fs from "fs";
import fsp from "fs/promises";
import os from "os";
import path from "path";

export function expandLocalPath(raw: string): string {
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

export function splitCommandLine(input: string): string[] {
  const tokens: string[] = [];
  let current = "";
  let inQuote: '"' | "'" | null = null;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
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
  return tokens;
}

/**
 * If an executable path is inside a Steam library folder
 * (e.g. ~/.local/share/Steam/steamapps/common/Among Us/Among Us.exe),
 * locate the matching appmanifest_<appid>.acf and return its Steam AppID.
 */
export async function findSteamAppIdForPath(
  filePath: string
): Promise<string | null> {
  const normalized = filePath.replace(/\\/g, "/");
  const match = normalized.match(/^(.*\/steamapps)\/common\/([^/]+)(?:\/|$)/i);
  if (!match) return null;

  const steamAppsDir = match[1];
  const installDirName = match[2].toLowerCase();

  try {
    const files = await fsp.readdir(steamAppsDir);
    for (const file of files) {
      if (!/^appmanifest_\d+\.acf$/i.test(file)) continue;
      try {
        const content = await fsp.readFile(path.join(steamAppsDir, file), "utf-8");
        const dirMatch = content.match(/"installdir"\s+"([^"]+)"/i);
        const idMatch = content.match(/"appid"\s+"(\d+)"/i);
        if (
          dirMatch &&
          idMatch &&
          dirMatch[1].trim().toLowerCase() === installDirName
        ) {
          return idMatch[1];
        }
      } catch {
        // skip unreadable manifest
      }
    }
  } catch {
    return null;
  }

  return null;
}

function findInstalledProton(): { protonBin: string; steamRoot: string } | null {
  const home = os.homedir();
  const steamRoots = [
    path.join(home, ".local/share/Steam"),
    path.join(home, ".steam/steam"),
  ];
  for (const steamRoot of steamRoots) {
    const commonDir = path.join(steamRoot, "steamapps/common");
    if (!fs.existsSync(commonDir)) continue;
    try {
      const dirs = fs
        .readdirSync(commonDir)
        .filter((d) => d.toLowerCase().startsWith("proton"))
        .sort()
        .reverse();
      for (const d of dirs) {
        const candidate = path.join(commonDir, d, "proton");
        if (fs.existsSync(candidate)) {
          return { protonBin: candidate, steamRoot };
        }
      }
    } catch {
      // ignore
    }
  }
  return null;
}

function commandExists(bin: string): boolean {
  const pathEnv = process.env.PATH || "";
  for (const dir of pathEnv.split(path.delimiter)) {
    if (!dir) continue;
    const full = path.join(dir, bin);
    if (fs.existsSync(full)) return true;
  }
  return false;
}

function buildDesktopEnv(extra?: Record<string, string>): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, ...extra };
  if (process.platform === "linux") {
    const uid = typeof process.getuid === "function" ? process.getuid() : 1000;
    if (!env.XDG_RUNTIME_DIR) {
      const runtimeDir = `/run/user/${uid}`;
      if (fs.existsSync(runtimeDir)) env.XDG_RUNTIME_DIR = runtimeDir;
    }
    if (!env.DBUS_SESSION_BUS_ADDRESS && env.XDG_RUNTIME_DIR) {
      const busPath = path.join(env.XDG_RUNTIME_DIR, "bus");
      if (fs.existsSync(busPath)) {
        env.DBUS_SESSION_BUS_ADDRESS = `unix:path=${busPath}`;
      }
    }
    if (!env.DISPLAY && fs.existsSync("/tmp/.X11-unix/X0")) {
      env.DISPLAY = ":0";
    }
    if (!env.WAYLAND_DISPLAY && env.XDG_RUNTIME_DIR) {
      if (fs.existsSync(path.join(env.XDG_RUNTIME_DIR, "wayland-0"))) {
        env.WAYLAND_DISPLAY = "wayland-0";
      }
    }
  }
  return env;
}

function spawnAndCheckImmediateError(
  cmd: string,
  args: string[],
  options: { cwd?: string; env?: NodeJS.ProcessEnv }
): Promise<ChildProcess> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const child = spawn(cmd, args, {
      cwd: options.cwd,
      env: options.env,
      detached: true,
      stdio: "ignore",
    });

    child.once("error", (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });

    // Give the OS 180ms to surface immediate exec errors (ENOENT, EACCES, ENOEXEC)
    setTimeout(() => {
      if (!settled) {
        settled = true;
        child.unref();
        resolve(child);
      }
    }, 180);
  });
}

export async function launchLocalProgram(params: {
  gameId: string;
  executablePath: string | null;
  launchUri: string | null;
  launchArgs: string | null;
  linkedAccount: {
    handle: string;
    profileId: string | null;
    launchFlagTemplate: string | null;
  } | null;
}): Promise<{ summary: string; launchedUri?: string }> {
  const extraArgs: string[] = [];
  if (params.launchArgs) {
    extraArgs.push(...splitCommandLine(params.launchArgs));
  }
  if (params.linkedAccount?.launchFlagTemplate) {
    const interpolated = params.linkedAccount.launchFlagTemplate
      .replace(/\{\{handle\}\}/g, params.linkedAccount.handle)
      .replace(/\{\{profileId\}\}/g, params.linkedAccount.profileId || "");
    extraArgs.push(...splitCommandLine(interpolated));
  }

  // 1. If explicit steam:// or desktop URI is provided without a native executable
  if (params.launchUri && /^steam:\/\//i.test(params.launchUri)) {
    const uri = params.launchUri;
    if (process.platform === "linux") {
      const bin = commandExists("steam") ? "steam" : "xdg-open";
      await spawnAndCheckImmediateError(bin, [uri], { env: buildDesktopEnv() });
    } else if (process.platform === "darwin") {
      await spawnAndCheckImmediateError("open", [uri], { env: buildDesktopEnv() });
    } else {
      await spawnAndCheckImmediateError("cmd", ["/c", "start", "", uri], {
        env: buildDesktopEnv(),
      });
    }
    return { summary: `Launched via Steam (${uri})`, launchedUri: uri };
  }

  if (!params.executablePath) {
    throw new Error("No executable path or launch URI configured.");
  }

  let cmd = expandLocalPath(params.executablePath);
  let cmdArgs = [...extraArgs];

  // 2. Check if this executable belongs to a Steam game (e.g. steamapps/common/Among Us/Among Us.exe)
  const steamAppId = await findSteamAppIdForPath(cmd);
  if (steamAppId) {
    const steamUri = `steam://rungameid/${steamAppId}`;
    if (process.platform === "linux") {
      const bin = commandExists("steam") ? "steam" : "xdg-open";
      await spawnAndCheckImmediateError(bin, [steamUri], {
        env: buildDesktopEnv(),
      });
    } else if (process.platform === "darwin") {
      await spawnAndCheckImmediateError("open", [steamUri], {
        env: buildDesktopEnv(),
      });
    } else {
      await spawnAndCheckImmediateError("cmd", ["/c", "start", "", steamUri], {
        env: buildDesktopEnv(),
      });
    }
    return {
      summary: `Launched Steam game (${steamUri})`,
      launchedUri: steamUri,
    };
  }

  // 3. Parse Linux .desktop shortcut files if browsed directly
  if (cmd.endsWith(".desktop") && fs.existsSync(cmd)) {
    const content = await fsp.readFile(cmd, "utf-8");
    const m = content.match(/^Exec=(.*)$/m);
    if (m) {
      const cleaned = m[1].replace(/%[fFuUdDnNickvm]/g, "").trim();
      const parts = splitCommandLine(cleaned);
      if (parts.length > 0) {
        let idx = 0;
        if (parts[0] === "env") {
          idx = 1;
          while (idx < parts.length && parts[idx].includes("=")) idx++;
        }
        cmd = parts[idx] || cmd;
        cmdArgs = [...parts.slice(idx + 1), ...cmdArgs];
      }
    }
  }

  const cwd =
    path.isAbsolute(cmd) && fs.existsSync(path.dirname(cmd))
      ? path.dirname(cmd)
      : undefined;

  // 4. Standalone Windows .exe on Linux -> run via umu-run, Wine, or Steam Proton!
  if (process.platform === "linux" && cmd.toLowerCase().endsWith(".exe")) {
    if (!fs.existsSync(cmd)) {
      throw new Error(`Executable not found: ${cmd}`);
    }

    if (commandExists("umu-run")) {
      await spawnAndCheckImmediateError("umu-run", [cmd, ...cmdArgs], {
        cwd,
        env: buildDesktopEnv(),
      });
      return { summary: `Launched via UMU Proton (${path.basename(cmd)})` };
    }

    if (commandExists("wine") || commandExists("wine64")) {
      const wineBin = commandExists("wine") ? "wine" : "wine64";
      await spawnAndCheckImmediateError(wineBin, [cmd, ...cmdArgs], {
        cwd,
        env: buildDesktopEnv(),
      });
      return { summary: `Launched via Wine (${path.basename(cmd)})` };
    }

    const proton = findInstalledProton();
    if (proton) {
      const compatData = path.join(
        os.homedir(),
        ".local/share/vortex/compatdata",
        params.gameId
      );
      fs.mkdirSync(compatData, { recursive: true });
      await spawnAndCheckImmediateError(
        "python3",
        [proton.protonBin, "run", cmd, ...cmdArgs],
        {
          cwd,
          env: buildDesktopEnv({
            STEAM_COMPAT_CLIENT_INSTALL_PATH: proton.steamRoot,
            STEAM_COMPAT_DATA_PATH: compatData,
          }),
        }
      );
      return { summary: `Launched via Steam Proton (${path.basename(cmd)})` };
    }

    throw new Error(
      `Cannot run Windows .exe directly on Linux without Wine or Steam Proton installed.`
    );
  }

  // 5. macOS .app bundle
  if (process.platform === "darwin" && cmd.endsWith(".app")) {
    await spawnAndCheckImmediateError(
      "open",
      [cmd, ...(cmdArgs.length ? ["--args", ...cmdArgs] : [])],
      { env: buildDesktopEnv() }
    );
    return { summary: `Launched ${path.basename(cmd)}` };
  }

  // 6. Standard native executable / command
  await spawnAndCheckImmediateError(cmd, cmdArgs, {
    cwd,
    env: buildDesktopEnv(),
  });
  return { summary: `Launched ${path.basename(cmd)}` };
}
