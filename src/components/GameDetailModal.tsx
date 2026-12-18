"use client";

import { useState } from "react";
import {
  Cloud,
  Download,
  Laptop,
  Loader2,
  Play,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  UserCheck,
  X,
} from "lucide-react";
import { PLATFORM_META, type GameCategory, type GamePlatform } from "@/lib/catalog";
import type {
  CloudSaveDTO,
  DeviceDTO,
  GameDTO,
  LinkedAccountDTO,
} from "@/lib/types";

interface GameDetailModalProps {
  game: GameDTO;
  accounts: LinkedAccountDTO[];
  devices: DeviceDTO[];
  selectedDeviceId: string | null;
  isMobile?: boolean;
  onClose: () => void;
  onUpdated: (game: GameDTO) => void;
  onDeleted: (gameId: string) => void;
  onLaunch: (game: GameDTO, syncSavesBefore: boolean) => void;
  onUpdate: (game: GameDTO) => void;
  onRefreshSaves: () => void;
}

function formatBytesClient(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

export function GameDetailModal({
  game,
  accounts,
  devices,
  selectedDeviceId,
  isMobile = false,
  onClose,
  onUpdated,
  onDeleted,
  onLaunch,
  onUpdate,
  onRefreshSaves,
}: GameDetailModalProps) {
  const [tab, setTab] = useState<"config" | "saves" | "devices">("config");
  const [title, setTitle] = useState(game.title);
  const [category, setCategory] = useState<GameCategory>(
    game.category as GameCategory
  );
  const [platform, setPlatform] = useState<GamePlatform>(
    (game.platform as GamePlatform) || "CUSTOM"
  );
  const [description, setDescription] = useState(game.description || "");
  const [launchUri, setLaunchUri] = useState(game.launchUri || "");
  const [executablePath, setExecutablePath] = useState(
    game.executablePath || ""
  );
  const [launchArgs, setLaunchArgs] = useState(game.launchArgs || "");
  const [savePath, setSavePath] = useState(game.savePath || "");
  const [coverUrl, setCoverUrl] = useState(game.coverUrl || "");
  const [linkedAccountId, setLinkedAccountId] = useState(
    game.linkedAccountId || ""
  );
  const [autoSyncSaves, setAutoSyncSaves] = useState(game.autoSyncSaves);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Per-device override state
  const [overrideDeviceId, setOverrideDeviceId] = useState(
    selectedDeviceId || devices[0]?.id || ""
  );
  const existingOverride = game.deviceConfigs?.find(
    (c) => c.deviceId === overrideDeviceId
  );
  const [overrideExe, setOverrideExe] = useState(
    existingOverride?.executablePath || ""
  );
  const [overrideSave, setOverrideSave] = useState(
    existingOverride?.savePath || ""
  );

  // Cloud saves upload state
  const [saves, setSaves] = useState<CloudSaveDTO[]>(game.cloudSaves || []);
  const [saveLabel, setSaveLabel] = useState("");
  const [uploading, setUploading] = useState(false);

  function handleSelectOverrideDevice(devId: string) {
    setOverrideDeviceId(devId);
    const found = game.deviceConfigs?.find((c) => c.deviceId === devId);
    setOverrideExe(found?.executablePath || "");
    setOverrideSave(found?.savePath || "");
  }

  async function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/games/${game.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          category,
          platform,
          description: description || null,
          launchUri: launchUri || null,
          executablePath: executablePath || null,
          launchArgs: launchArgs || null,
          savePath: savePath || null,
          coverUrl: coverUrl || null,
          linkedAccountId: linkedAccountId || null,
          autoSyncSaves,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg(data.error || "Failed to update game");
        return;
      }
      onUpdated(data.game);
      setStatusMsg("Configuration saved & synced to your VORTEX account!");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveDeviceOverride(e: React.FormEvent) {
    e.preventDefault();
    if (!overrideDeviceId) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/games/${game.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deviceConfig: {
            deviceId: overrideDeviceId,
            executablePath: overrideExe || null,
            savePath: overrideSave || null,
            isInstalled: true,
          },
        }),
      });
      const data = await res.json();
      if (res.ok) {
        onUpdated(data.game);
        setStatusMsg("Device-specific paths saved!");
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleUploadSave(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setStatusMsg(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("gameId", game.id);
      if (saveLabel.trim()) form.append("label", saveLabel.trim());

      const res = await fetch("/api/saves", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg(data.error || "Upload failed");
        return;
      }
      setSaves((prev) => [data.save, ...prev]);
      setSaveLabel("");
      onRefreshSaves();
      setStatusMsg("Cloud save uploaded successfully!");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handleDeleteSave(saveId: string) {
    const res = await fetch(`/api/saves/${saveId}`, { method: "DELETE" });
    if (res.ok) {
      setSaves((prev) => prev.filter((s) => s.id !== saveId));
      onRefreshSaves();
    }
  }

  async function handleDeleteGame() {
    setDeleting(true);
    try {
      const res = await fetch(`/api/games/${game.id}`, { method: "DELETE" });
      if (res.ok) {
        onDeleted(game.id);
        onClose();
      }
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="glass-panel w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl overflow-hidden shadow-2xl">
        {/* Hero Header */}
        <div
          className="relative px-6 py-5 border-b border-white/10"
          style={{
            background: `linear-gradient(135deg, ${game.accentColor}33 0%, rgba(10,15,28,0.95) 70%)`,
          }}
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/10 text-cyan-200">
                  {PLATFORM_META[game.platform as GamePlatform]?.label ||
                    game.platform}
                </span>
                <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-900/70 text-slate-300">
                  {game.category.replace("_", " / ")}
                </span>
              </div>
              <h2 className="text-2xl font-bold text-white">{game.title}</h2>
              {game.linkedAccount && (
                <p className="text-xs text-emerald-300 mt-1 flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5" />
                  Linked Account: <strong>{game.linkedAccount.handle}</strong> (
                  {game.linkedAccount.accountLabel})
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              {isMobile ? (
                <button
                  onClick={() => onUpdate(game)}
                  className="px-4 py-2 rounded-xl text-sm font-bold bg-gradient-to-r from-violet-500 to-cyan-500 text-white hover:brightness-110 transition flex items-center gap-1.5 shadow-lg shadow-violet-500/25 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  {game.updateStatus === "UPDATE_QUEUED"
                    ? "Update Queued"
                    : "Update Game"}
                </button>
              ) : (
                <button
                  onClick={() => onLaunch(game, autoSyncSaves)}
                  className="px-4 py-2 rounded-xl text-sm font-bold bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 hover:brightness-110 transition flex items-center gap-1.5 shadow-lg shadow-cyan-500/25 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Play Now
                </button>
              )}
              <button
                onClick={onClose}
                className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex gap-2 mt-4">
            <button
              onClick={() => setTab("config")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                tab === "config"
                  ? "bg-white/15 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Launch & Account Config
            </button>
            <button
              onClick={() => setTab("saves")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                tab === "saves"
                  ? "bg-white/15 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Cloud className="w-3.5 h-3.5" />
              Cloud Saves ({saves.length})
            </button>
            <button
              onClick={() => setTab("devices")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                tab === "devices"
                  ? "bg-white/15 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Laptop className="w-3.5 h-3.5" />
              Per-Device Paths
            </button>
          </div>
        </div>

        {statusMsg && (
          <div className="mx-6 mt-3 rounded-xl bg-cyan-500/10 border border-cyan-500/30 px-4 py-2 text-xs text-cyan-200">
            {statusMsg}
          </div>
        )}

        <div className="p-6 overflow-y-auto flex-1">
          {tab === "config" && (
            <form onSubmit={handleSaveConfig} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Title
                  </label>
                  <input
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2 text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Linked Gaming Profile / Account
                  </label>
                  <select
                    value={linkedAccountId}
                    onChange={(e) => setLinkedAccountId(e.target.value)}
                    className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2 text-sm text-white focus:outline-none focus:border-cyan-400"
                  >
                    <option value="">No linked profile</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.accountLabel} — {a.handle} ({a.platform})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Launch URI / Protocol
                  </label>
                  <input
                    value={launchUri}
                    onChange={(e) => setLaunchUri(e.target.value)}
                    placeholder="roblox-player:// or com.epicgames.launcher://"
                    className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2 text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Default Executable Path
                  </label>
                  <input
                    value={executablePath}
                    onChange={(e) => setExecutablePath(e.target.value)}
                    placeholder="C:\Path\To\Game.exe"
                    className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2 text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Default Save Folder Path
                  </label>
                  <input
                    value={savePath}
                    onChange={(e) => setSavePath(e.target.value)}
                    placeholder="%APPDATA%\.minecraft\saves"
                    className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2 text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Launch Arguments
                  </label>
                  <input
                    value={launchArgs}
                    onChange={(e) => setLaunchArgs(e.target.value)}
                    placeholder="--fullscreen"
                    className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2 text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as GameCategory)}
                    className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3 py-2 text-sm text-white"
                  >
                    <option value="GAME">Game</option>
                    <option value="LAUNCHER">Launcher</option>
                    <option value="WEB_CLOUD">Web / Cloud</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Platform
                  </label>
                  <select
                    value={platform}
                    onChange={(e) => setPlatform(e.target.value as GamePlatform)}
                    className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3 py-2 text-sm text-white"
                  >
                    {Object.entries(PLATFORM_META).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Cover URL
                  </label>
                  <input
                    value={coverUrl}
                    onChange={(e) => setCoverUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Description / Notes
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2 text-sm text-white"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSyncSaves}
                  onChange={(e) => setAutoSyncSaves(e.target.checked)}
                  className="accent-cyan-400"
                />
                Auto-sync Cloud Saves before & after launching on paired PCs
              </label>

              <div className="flex items-center justify-between pt-3 border-t border-white/10">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDeleteGame}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-rose-400 hover:bg-rose-500/15 transition flex items-center gap-1.5 cursor-pointer"
                >
                  {deleting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  Remove from Library
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl text-sm font-semibold bg-cyan-500 hover:bg-cyan-400 text-slate-950 transition flex items-center gap-2 cursor-pointer"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  Save Changes
                </button>
              </div>
            </form>
          )}

          {tab === "saves" && (
            <div className="space-y-4">
              {!isMobile && (
                <div className="rounded-xl bg-slate-950/70 border border-white/10 p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      value={saveLabel}
                      onChange={(e) => setSaveLabel(e.target.value)}
                      placeholder="Snapshot label (e.g. Survival World Day 40)"
                      className="flex-1 rounded-xl bg-slate-900 border border-white/10 px-3.5 py-2 text-sm text-white"
                    />
                    <label className="px-4 py-2 rounded-xl text-xs font-semibold bg-cyan-500 hover:bg-cyan-400 text-slate-950 transition flex items-center justify-center gap-2 cursor-pointer">
                      {uploading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Upload className="w-4 h-4" />
                      )}
                      Upload Save (.zip / file)
                      <input
                        type="file"
                        className="hidden"
                        onChange={handleUploadSave}
                        disabled={uploading}
                      />
                    </label>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Tip: When running the VORTEX Companion on your PC, saves in{" "}
                    <code className="text-cyan-300">
                      {game.savePath || "your configured save folder"}
                    </code>{" "}
                    are zipped &amp; synced here automatically!
                  </p>
                </div>
              )}

              {saves.length === 0 ? (
                <div className="text-center py-8 text-slate-400 text-sm">
                  No cloud saves uploaded for {game.title} yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {saves.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-xl bg-slate-950/70 border border-white/10 px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">
                          {s.label}
                        </p>
                        <p className="text-xs text-slate-400">
                          {s.fileName} • {formatBytesClient(s.sizeBytes)} •{" "}
                          {new Date(s.createdAt).toLocaleString()}
                          {s.device ? ` • ${s.device.name}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {!isMobile && (
                          <a
                            href={`/api/saves/${s.id}/download`}
                            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white flex items-center gap-1"
                          >
                            <Download className="w-3.5 h-3.5" /> Download
                          </a>
                        )}
                        <button
                          onClick={() => handleDeleteSave(s.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "devices" && (
            <div className="space-y-4">
              {devices.length === 0 ? (
                <div className="text-center py-8 text-slate-400 text-sm">
                  No devices paired yet. Go to{" "}
                  <strong className="text-white">Devices & Companion</strong> in
                  the sidebar to pair your PC or laptop.
                </div>
              ) : (
                <form onSubmit={handleSaveDeviceOverride} className="space-y-4">
                  <p className="text-xs text-slate-400">
                    Different PCs often store games and saves in different
                    folders (e.g. Windows vs macOS vs Linux). Set device-specific
                    paths below so VORTEX launches smoothly on every computer.
                  </p>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">
                      Select Paired Device
                    </label>
                    <select
                      value={overrideDeviceId}
                      onChange={(e) =>
                        handleSelectOverrideDevice(e.target.value)
                      }
                      className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2 text-sm text-white"
                    >
                      {devices.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.platform} • {d.status})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">
                      Executable Path on This Device
                    </label>
                    <input
                      value={overrideExe}
                      onChange={(e) => setOverrideExe(e.target.value)}
                      placeholder="Leave blank to use default path or Launch URI"
                      className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">
                      Save Folder Path on This Device
                    </label>
                    <input
                      value={overrideSave}
                      onChange={(e) => setOverrideSave(e.target.value)}
                      placeholder="e.g. ~/.minecraft/saves or %APPDATA%\.minecraft\saves"
                      className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2 text-sm text-white"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-4 py-2 rounded-xl text-sm font-semibold bg-cyan-500 hover:bg-cyan-400 text-slate-950 flex items-center gap-1.5 cursor-pointer"
                    >
                      {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                      Save Device Paths
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
