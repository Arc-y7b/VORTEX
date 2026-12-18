"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  Laptop,
  Loader2,
  Monitor,
  Plus,
  Terminal,
  Trash2,
  Wifi,
  WifiOff,
} from "lucide-react";
import type { DeviceDTO } from "@/lib/types";

interface DevicesViewProps {
  devices: DeviceDTO[];
  onRefresh: () => void;
}

export function DevicesView({ devices, onRefresh }: DevicesViewProps) {
  const [name, setName] = useState("");
  const [platform, setPlatform] = useState<"WINDOWS" | "MACOS" | "LINUX">(
    "WINDOWS"
  );
  const [creating, setCreating] = useState(false);
  const [newToken, setNewToken] = useState<{
    name: string;
    token: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const serverOrigin =
    typeof window !== "undefined"
      ? window.location.origin
      : "http://localhost:3000";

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
        setNewToken({ name: data.device.name, token: data.device.pairingToken });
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

  function copyCommand(token: string) {
    const cmd = `npm run companion -- --server ${serverOrigin} --token ${token}`;
    navigator.clipboard.writeText(cmd);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white">
          Paired Devices & Desktop Companion
        </h2>
        <p className="text-sm text-slate-400 mt-1">
          Run the lightweight VORTEX Companion on your Windows, macOS, or Linux
          PCs to launch installed games & launchers remotely and auto-sync Cloud
          Saves across machines.
        </p>
      </div>

      {/* Newly Generated Token Card */}
      {newToken && (
        <div className="rounded-2xl bg-gradient-to-r from-cyan-500/15 via-blue-500/15 to-violet-500/15 border border-cyan-400/40 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-cyan-200 flex items-center gap-2">
              <Terminal className="w-4 h-4" />
              Pair &ldquo;{newToken.name}&rdquo; — Run this command on that PC
            </h3>
            <button
              onClick={() => copyCommand(newToken.token)}
              className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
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
          </div>
          <pre className="rounded-xl bg-slate-950/90 border border-white/10 p-3.5 text-xs text-cyan-300 overflow-x-auto">
            {`npm run companion -- --server ${serverOrigin} --token ${newToken.token}`}
          </pre>
          <p className="text-[11px] text-slate-300">
            Save this command — for security, the pairing token is shown only
            once. The companion automatically saves it to{" "}
            <code className="text-cyan-300">~/.vortex-agent.json</code> after
            the first run.
          </p>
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
              Device Name *
            </label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Home Gaming PC, Travel Laptop"
              className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">
              Operating System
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
                  {os}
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
            Generate Pairing Token
          </button>

          <div className="pt-2 border-t border-white/10 space-y-1.5 text-[11px] text-slate-400">
            <p className="font-semibold text-slate-300">How it works:</p>
            <p>1. Pair each computer you play on with VORTEX.</p>
            <p>
              2. Keep <code className="text-cyan-300">npm run companion</code>{" "}
              running in the background.
            </p>
            <p>
              3. Open VORTEX in any browser, pick your device in the top bar,
              and press <strong>Play</strong> — saves sync & games launch
              automatically!
            </p>
          </div>
        </form>

        {/* Device List */}
        <div className="lg:col-span-7 space-y-3">
          {devices.length === 0 ? (
            <div className="glass-panel rounded-2xl p-10 text-center space-y-2">
              <Laptop className="w-10 h-10 text-slate-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-300">
                No paired devices yet
              </p>
              <p className="text-xs text-slate-500">
                Pair your first computer on the left, or keep using Direct
                Protocol / Web Launch right from your browser!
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
                            : " • Waiting for first connection"}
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
