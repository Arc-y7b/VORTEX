export type CompanionPlatform = "WINDOWS" | "MACOS" | "LINUX";

export interface PlatformSetupGuide {
  id: CompanionPlatform;
  label: string;
  terminalName: string;
  shortcutHint: string;
  pasteHint: string;
  openSteps: string[];
  launcherExt: string;
  launcherTip: string;
}

export function detectBrowserPlatform(): CompanionPlatform {
  if (typeof navigator === "undefined") return "WINDOWS";
  const ua = (navigator.userAgent || "").toLowerCase();
  if (ua.includes("mac")) return "MACOS";
  if (ua.includes("linux") && !ua.includes("android")) return "LINUX";
  return "WINDOWS";
}

export function getPlatformGuide(platform: CompanionPlatform): PlatformSetupGuide {
  switch (platform) {
    case "WINDOWS":
      return {
        id: "WINDOWS",
        label: "Windows",
        terminalName: "PowerShell",
        shortcutHint: 'Press Windows key → type "PowerShell" → press Enter',
        pasteHint: "Right-click inside the window (or press Ctrl + V), then press Enter",
        openSteps: [
          'Press the Windows key on your keyboard (bottom-left) and type "PowerShell".',
          'Click "Windows PowerShell" (or "Terminal") to open the black/blue command window.',
          "Paste the command below into that window (Ctrl + V or right-click) and press Enter.",
        ],
        launcherExt: ".bat",
        launcherTip:
          'Prefer not to use Terminal? Download the .bat file and double-click it. If Windows asks, click "More info" → "Run anyway".',
      };
    case "MACOS":
      return {
        id: "MACOS",
        label: "macOS",
        terminalName: "Terminal",
        shortcutHint: 'Press Cmd (⌘) + Space → type "Terminal" → press Enter',
        pasteHint: "Press Cmd (⌘) + V to paste, then press Enter",
        openSteps: [
          "Press Command (⌘) + Space on your keyboard to open Spotlight Search.",
          'Type "Terminal" and press Enter to open the Terminal window.',
          "Press Command (⌘) + V to paste the command below, then press Enter.",
        ],
        launcherExt: ".command",
        launcherTip:
          "Or download the launcher file and run it in Terminal anytime to reconnect.",
      };
    case "LINUX":
      return {
        id: "LINUX",
        label: "Linux",
        terminalName: "Terminal",
        shortcutHint: "Press Ctrl + Alt + T (or open Terminal from your Apps menu)",
        pasteHint: "Press Ctrl + Shift + V (or right-click → Paste), then press Enter",
        openSteps: [
          'Press Ctrl + Alt + T on your keyboard (or open "Terminal" from your Apps menu).',
          "Paste the command below using Ctrl + Shift + V (or right-click → Paste).",
          "Press Enter and keep the Terminal window open while you use VORTEX.",
        ],
        launcherExt: ".sh",
        launcherTip:
          "Or download the .sh file and run it from your Downloads folder.",
      };
  }
}

function cleanServerOrigin(origin: string): string {
  return origin.replace(/\/+$/, "").replace(/["`$\\]/g, "");
}

function cleanToken(token: string): string {
  return token.replace(/[^a-zA-Z0-9._-]/g, "");
}

export function buildCompanionCommand(
  serverOrigin: string,
  token: string,
  platform: CompanionPlatform
): string {
  const origin = cleanServerOrigin(serverOrigin);
  const safeToken = cleanToken(token);
  const scriptUrl = `${origin}/vortex-companion.cjs`;

  if (platform === "WINDOWS") {
    return `iwr -UseBasicParsing "${scriptUrl}" -OutFile "$env:USERPROFILE\\.vortex-companion.cjs"; node "$env:USERPROFILE\\.vortex-companion.cjs" --server "${origin}" --token "${safeToken}"`;
  }

  return `curl -fsSL "${scriptUrl}" -o "$HOME/.vortex-companion.cjs" && node "$HOME/.vortex-companion.cjs" --server "${origin}" --token "${safeToken}"`;
}

export function buildReconnectCommand(platform: CompanionPlatform): string {
  if (platform === "WINDOWS") {
    return `node "$env:USERPROFILE\\.vortex-companion.cjs"`;
  }
  return `node "$HOME/.vortex-companion.cjs"`;
}

export function downloadCompanionLauncher(params: {
  serverOrigin: string;
  token: string;
  deviceName: string;
  platform: CompanionPlatform;
}) {
  const origin = cleanServerOrigin(params.serverOrigin);
  const safeToken = cleanToken(params.token);
  const scriptUrl = `${origin}/vortex-companion.cjs`;
  const slug =
    params.deviceName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "my-pc";

  let filename: string;
  let content: string;

  if (params.platform === "WINDOWS") {
    filename = `start-vortex-${slug}.bat`;
    content = [
      "@echo off",
      "title VORTEX Desktop Companion",
      "echo ==========================================",
      "echo   VORTEX Desktop Companion",
      "echo ==========================================",
      "where node >nul 2>nul",
      "if errorlevel 1 (",
      "  echo.",
      "  echo Node.js is required once to run the VORTEX Companion.",
      "  echo Opening https://nodejs.org so you can install the free LTS version...",
      "  start https://nodejs.org/",
      "  echo After installing Node.js, double-click this file again!",
      "  pause",
      "  exit /b 1",
      ")",
      "echo Downloading VORTEX Companion...",
      `powershell -NoProfile -Command "Invoke-WebRequest -UseBasicParsing -Uri '${scriptUrl}' -OutFile '%USERPROFILE%\\.vortex-companion.cjs'"`,
      "if errorlevel 1 (",
      "  echo Could not download the companion. Check your internet connection.",
      "  pause",
      "  exit /b 1",
      ")",
      "echo Starting VORTEX Companion... Keep this window open while playing!",
      `node "%USERPROFILE%\\.vortex-companion.cjs" --server "${origin}" --token "${safeToken}"`,
      "pause",
      "",
    ].join("\r\n");
  } else {
    const ext = params.platform === "MACOS" ? ".command" : ".sh";
    filename = `start-vortex-${slug}${ext}`;
    content = [
      "#!/usr/bin/env bash",
      "set -e",
      'echo "=========================================="',
      'echo "  VORTEX Desktop Companion"',
      'echo "=========================================="',
      "if ! command -v node >/dev/null 2>&1; then",
      '  echo ""',
      '  echo "Node.js is required once to run the VORTEX Companion."',
      '  echo "Install the free LTS version from: https://nodejs.org/"',
      '  echo "Then run this file again!"',
      '  read -r -p "Press Enter to close..."',
      "  exit 1",
      "fi",
      'echo "Downloading VORTEX Companion..."',
      `curl -fsSL "${scriptUrl}" -o "$HOME/.vortex-companion.cjs"`,
      'echo "Starting VORTEX Companion... Keep this window open while playing!"',
      `node "$HOME/.vortex-companion.cjs" --server "${origin}" --token "${safeToken}"`,
      "",
    ].join("\n");
  }

  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
