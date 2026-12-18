"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  HelpCircle,
  Laptop,
  Loader2,
  Monitor,
  Plus,
  Terminal,
  Trash2,
  Wifi,
  WifiOff,
} from "lucide-react";
import {
  buildCompanionCommand,
  buildReconnectCommand,
  detectBrowserPlatform,
  downloadCompanionLauncher,
  getPlatformGuide,
  type CompanionPlatform,
} from "@/lib/companion-setup";
import type { DeviceDTO } from "@/lib/types";

interface DevicesViewProps {
  devices: DeviceDTO[];
  onRefresh: () => void;
}

export function DevicesView({ devices, onRefresh }: DevicesViewProps) {
  const [name, setName] = useState("");
  const [platform, setPlatform] = useState<CompanionPlatform>("WINDOWS");
  const [creating, setCreating] = useState(false);
  const [newToken, setNewToken] = useState<{
    name: string;
    token: string;
    platform: CompanionPlatform;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedReconnect, setCopiedReconnect] = useState(false);

  useEffect(() => {
    setPlatform(detectBrowserPlatform());
  }, []);

  const serverOrigin =
    typeof window !== "undefined"
      ? window.location.origin
      : process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/devices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, platform }),
      });
      const data = await res.json();
      if (res.ok && data.device) {
        setNewToken({
          name: data.device.name,
          token: data.device.pairingToken,
          platform,
        });
        setName("");
        onRefresh();
      }
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/devices/${id}`, { method: "DELETE" });
    if (res.ok) onRefresh();
  }

  const activeGuide = getPlatformGuide(newToken?.platform ?? platform);
  const activeCommand = newToken
    ? buildCompanionCommand(serverOrigin, newToken.token, newToken.platform)
    : "";
  const reconnectCommand = buildReconnectCommand(
    newToken?.platform ?? platform
  );

  function copyCommand() {
    if (!activeCommand) return;
    navigator.clipboard.writeText(activeCommand);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function copyReconnect() {
    navigator.clipboard.writeText(reconnectCommand);
    setCopiedReconnect(true);
    setTimeout(() => setCopiedReconnect(false), 2000);
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white">
          Paired Devices &amp; Desktop Companion
        </h2>
        <p className="text-sm text-slate-400 mt-1">
          Connect your Windows, Mac, or Linux computer so VORTEX can scan your
          installed games, launch them remotely, and sync Cloud Saves
          automatically.
        </p>
      </div>

      {/* Newly Generated Token Card — Beginner-Friendly Step-by-Step Guide */}
      {newToken && (
        <div className="rounded-2xl bg-gradient-to-br from-cyan-500/15 via-blue-500/15 to-violet-500/15 border border-cyan-400/40 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-cyan-100 flex items-center gap-2">
                <Terminal className="w-4 h-4 text-cyan-300" />
                Connect &ldquo;{newToken.name}&rdquo; — Follow These 3 Easy Steps
              </h3>
              <p className="text-xs text-cyan-200/80 mt-0.5">
                You will run a short command in your computer&apos;s{" "}
                <strong>{activeGuide.terminalName}</strong> app (not in your web
                browser).
              </p>
            </div>

            {/* OS switcher in case user picked a different OS */}
            <div className="flex items-center gap-1 rounded-xl bg-slate-950/70 p-1 border border-white/10">
              {(["WINDOWS", "MACOS", "LINUX"] as const).map((os) => (
                <button
                  key={os}
                  type="button"
                  onClick={() =>
                    setNewToken((prev) =>
                      prev ? { ...prev, platform: os } : prev
                    )
                  }
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                    newToken.platform === os
                      ? "bg-cyan-500 text-slate-950"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  {os === "MACOS"
                    ? "macOS"
                    : os === "WINDOWS"
                      ? "Windows"
                      : "Linux"}
                </button>
              ))}
            </div>
          </div>

          {/* Step 1: Node.js */}
          <div className="rounded-xl bg-slate-950/60 border border-white/10 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-white">
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-300 text-[11px] mr-2">
                  1
                </span>
                Make sure Node.js is installed (one-time setup)
              </p>
              <p className="text-[11px] text-slate-400 pl-7">
                Already have Node.js on this PC? Skip straight to Step 2.
                Otherwise install the free <strong>LTS</strong> version first.
              </p>
            </div>
            <a
              href="https://nodejs.org/"
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition"
            >
              Get Free Node.js (LTS)
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          {/* Step 2: How to open Terminal */}
          <div className="rounded-xl bg-slate-950/60 border border-white/10 p-3.5 space-y-2">
            <p className="text-xs font-bold text-white">
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-300 text-[11px] mr-2">
                2
              </span>
              Open {activeGuide.terminalName} on &ldquo;{newToken.name}&rdquo;
            </p>
            <ol className="list-decimal list-inside space-y-1 text-xs text-slate-300 pl-7">
              {activeGuide.openSteps.map((step, idx) => (
                <li key={idx}>{step}</li>
              ))}
            </ol>
          </div>

          {/* Step 3: Copy command or Download one-click launcher */}
          <div className="rounded-xl bg-slate-950/60 border border-white/10 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-white">
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-300 text-[11px] mr-2">
                  3
                </span>
                Paste this command into {activeGuide.terminalName} &amp; press
                Enter
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={copyCommand}
                  className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5" /> Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" /> Copy Command
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadCompanionLauncher({
                      serverOrigin,
                      token: newToken.token,
                      deviceName: newToken.name,
                      platform: newToken.platform,
                    })
                  }
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition"
                >
                  <Download className="w-3.5 h-3.5 text-cyan-300" />
                  Download Launcher ({activeGuide.launcherExt})
                </button>
              </div>
            </div>

            <pre className="rounded-xl bg-slate-950 border border-white/10 p-3 text-xs text-cyan-300 overflow-x-auto select-all">
              {activeCommand}
            </pre>

            <div className="space-y-1 text-[11px] text-slate-300">
              <p>
                <strong>Tip:</strong> {activeGuide.pasteHint}. Keep that{" "}
                {activeGuide.terminalName} window open while playing — this PC
                will turn <span className="text-emerald-300 font-semibold">ONLINE</span>{" "}
                below in a few seconds!
              </p>
              <p className="text-slate-400">{activeGuide.launcherTip}</p>
              <p className="text-amber-200/90">
                Save the launcher file or command — for security, this pairing
                token is only shown once. After your first run, your computer
                remembers it automatically.
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Pair Form */}
        <form
          onSubmit={handleCreate}
          className="lg:col-span-5 glass-panel rounded-2xl p-5 space-y-4 h-fit"
        >
          <h3 className="font-semibold text-white flex items-center gap-2 text-sm">
            <Plus className="w-4 h-4 text-cyan-400" />
            Pair a New PC / Laptop
          </h3>

          <div>
            <label className="block text-xs text-slate-300 mb-1">
              Computer Name *
            </label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Home Gaming PC, My Laptop"
              className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">
              Computer Operating System
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(["WINDOWS", "MACOS", "LINUX"] as const).map((os) => (
                <button
                  key={os}
                  type="button"
                  onClick={() => setPlatform(os)}
                  className={`py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    platform === os
                      ? "bg-cyan-500/20 text-cyan-300 border-cyan-400/50"
                      : "bg-slate-950/70 text-slate-400 border-white/10 hover:text-white"
                  }`}
                >
                  {os === "MACOS"
                    ? "macOS"
                    : os === "WINDOWS"
                      ? "Windows"
                      : "Linux"}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={creating}
            className="w-full py-2.5 rounded-xl text-sm font-semibold bg-gradient-to-r from-cyan-500 to-blue-600 hover:brightness-110 text-white flex items-center justify-center gap-2 cursor-pointer"
          >
            {creating && <Loader2 className="w-4 h-4 animate-spin" />}
            Generate Pairing Command
          </button>

          {/* Plain-English Guide for Non-Technical Users */}
          <div className="pt-3 border-t border-white/10 space-y-2 text-[11px] text-slate-400">
            <p className="font-semibold text-slate-200 flex items-center gap-1.5">
              <HelpCircle className="w-3.5 h-3.5 text-cyan-400" />
              New to Terminal? Here&apos;s how it works:
            </p>
            <p>
              1. Pick your computer&apos;s OS above and click{" "}
              <strong className="text-slate-200">
                Generate Pairing Command
              </strong>
              .
            </p>
            <p>
              2. Open{" "}
              <strong className="text-slate-200">
                {getPlatformGuide(platform).terminalName}
              </strong>{" "}
              on that computer ({getPlatformGuide(platform).shortcutHint}), then
              paste the command and press <strong>Enter</strong>.
            </p>
            <p>
              3. Leave that window open in the background. Your PC will appear{" "}
              <span className="text-emerald-300 font-semibold">ONLINE</span> on
              the right — now you can scan apps, sync saves, and press{" "}
              <strong className="text-slate-200">Play</strong> from any device!
            </p>
            <div className="rounded-lg bg-slate-950/70 border border-white/10 p-2.5 mt-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                  Already paired before? Reconnect in Terminal:
                </span>
                <button
                  type="button"
                  onClick={copyReconnect}
                  className="text-[10px] font-semibold text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedReconnect ? (
                    <>
                      <Check className="w-3 h-3" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" /> Copy
                    </>
                  )}
                </button>
              </div>
              <code className="block text-[11px] text-cyan-300 overflow-x-auto">
                {reconnectCommand}
              </code>
            </div>
            <p className="text-[10px] text-slate-500 pt-1">
              Note: Friends, Chats, and Web/Cloud games work right in your
              browser — you only need the Companion to launch local PC games or
              sync local save folders.
            </p>
          </div>
        </form>

        {/* Device List */}
        <div className="lg:col-span-7 space-y-3">
          {devices.length === 0 ? (
            <div className="glass-panel rounded-2xl p-10 text-center space-y-2">
              <Laptop className="w-10 h-10 text-slate-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-300">
                No paired computers yet
              </p>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Give your computer a name on the left to get easy step-by-step
                Terminal instructions — or keep using Web/Cloud games, Friends,
                and Chats straight from your browser!
              </p>
            </div>
          ) : (
            devices.map((dev) => {
              const online =
                dev.status === "ONLINE" || dev.status === "IN_GAME";
              let detectedApps: string[] = [];
              if (dev.detectedAppsJson) {
                try {
                  const parsed = JSON.parse(dev.detectedAppsJson);
                  if (Array.isArray(parsed)) {
                    detectedApps = parsed
                      .map((item) =>
                        typeof item === "string"
                          ? item
                          : typeof item?.name === "string"
                            ? item.name
                            : ""
                      )
                      .filter(Boolean);
                  }
                } catch {
                  detectedApps = [];
                }
              }

              return (
                <div
                  key={dev.id}
                  className="glass-card rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div
                        className={`w-11 h-11 rounded-xl flex items-center justify-center ${
                          online
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                            : "bg-slate-800/80 text-slate-400 border border-white/10"
                        }`}
                      >
                        <Monitor className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-white text-sm">
                            {dev.name}
                          </h4>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
                              online
                                ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                                : "bg-slate-800 text-slate-400"
                            }`}
                          >
                            {online ? (
                              <Wifi className="w-3 h-3" />
                            ) : (
                              <WifiOff className="w-3 h-3" />
                            )}
                            {dev.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {dev.platform}
                          {dev.hostname ? ` • ${dev.hostname}` : ""}
                          {dev.lastSeenAt
                            ? ` • Last seen ${new Date(dev.lastSeenAt).toLocaleTimeString()}`
                            : " • Waiting for Terminal companion to connect"}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => handleDelete(dev.id)}
                      className="p-2 rounded-xl text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                      title="Unpair device"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {detectedApps.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-white/5">
                      <span className="text-[10px] uppercase tracking-wider text-slate-500 mr-1">
                        Scanned ({detectedApps.length} apps):
                      </span>
                      {detectedApps.slice(0, 8).map((app) => (
                        <span
                          key={app}
                          className="text-[11px] px-2 py-0.5 rounded-md bg-cyan-500/10 text-cyan-200 border border-cyan-500/20"
                        >
                          {app}
                        </span>
                      ))}
                      {detectedApps.length > 8 && (
                        <span className="text-[11px] text-slate-400">
                          +{detectedApps.length - 8} more
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
