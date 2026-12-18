"use client";

import { useState } from "react";
import {
  Check,
  Gamepad2,
  Globe,
  Layers,
  Loader2,
  Plus,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import {
  CATALOG_PRESETS,
  PLATFORM_META,
  type CatalogPreset,
  type GameCategory,
  type GamePlatform,
} from "@/lib/catalog";
import type { GameDTO, LinkedAccountDTO } from "@/lib/types";

interface AddGameModalProps {
  existingSlugs: Set<string>;
  accounts: LinkedAccountDTO[];
  onClose: () => void;
  onAdded: (game: GameDTO) => void;
}

const ACCENT_SWATCHES = [
  "#06b6d4",
  "#38bdf8",
  "#22c55e",
  "#a855f7",
  "#ef4444",
  "#f97316",
  "#ec4899",
  "#eab308",
];

export function AddGameModal({
  existingSlugs,
  accounts,
  onClose,
  onAdded,
}: AddGameModalProps) {
  const [tab, setTab] = useState<"catalog" | "custom">("catalog");
  const [search, setSearch] = useState("");
  const [addingSlug, setAddingSlug] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Custom game form state
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<GameCategory>("GAME");
  const [platform, setPlatform] = useState<GamePlatform>("CUSTOM");
  const [description, setDescription] = useState("");
  const [launchUri, setLaunchUri] = useState("");
  const [executablePath, setExecutablePath] = useState("");
  const [launchArgs, setLaunchArgs] = useState("");
  const [savePath, setSavePath] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [accentColor, setAccentColor] = useState("#06b6d4");
  const [linkedAccountId, setLinkedAccountId] = useState("");
  const [autoSyncSaves, setAutoSyncSaves] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const filteredCatalog = CATALOG_PRESETS.filter(
    (p) =>
      p.title.toLowerCase().includes(search.toLowerCase()) ||
      p.platform.toLowerCase().includes(search.toLowerCase()) ||
      p.badge.toLowerCase().includes(search.toLowerCase())
  );

  async function addFromPreset(preset: CatalogPreset) {
    setError(null);
    setAddingSlug(preset.slug);
    try {
      const matchingAccount = accounts.find(
        (a) => a.platform === preset.platform
      );
      const res = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: preset.slug,
          title: preset.title,
          category: preset.category,
          platform: preset.platform,
          description: preset.description,
          accentColor: preset.accentColor,
          launchUri: preset.launchUri,
          executablePath:
            preset.defaultExecutablePaths.WINDOWS ||
            preset.defaultExecutablePaths.LINUX ||
            preset.defaultExecutablePaths.MACOS ||
            null,
          savePath:
            preset.defaultSavePaths.WINDOWS ||
            preset.defaultSavePaths.LINUX ||
            preset.defaultSavePaths.MACOS ||
            null,
          autoSyncSaves: Boolean(
            preset.defaultSavePaths.WINDOWS ||
              preset.defaultSavePaths.LINUX ||
              preset.defaultSavePaths.MACOS
          ),
          linkedAccountId: matchingAccount?.id || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to add game");
        return;
      }
      onAdded(data.game);
    } catch {
      setError("Network error while adding game");
    } finally {
      setAddingSlug(null);
    }
  }

  async function handleCustomSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/games", {
        method: "POST",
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
          accentColor,
          linkedAccountId: linkedAccountId || null,
          autoSyncSaves,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to create game");
        return;
      }
      onAdded(data.game);
      onClose();
    } catch {
      setError("Network error while creating game");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="glass-panel w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-cyan-400" />
              Add Game or Launcher to VORTEX
            </h2>
            <p className="text-xs text-slate-400">
              Pick from ready-made presets (Roblox, Minecraft, Epic Games,
              Steam...) or register any custom app.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-4 flex items-center gap-2">
          <button
            onClick={() => setTab("catalog")}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer flex items-center gap-2 ${
              tab === "catalog"
                ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                : "text-slate-400 hover:text-white bg-white/5 border border-transparent"
            }`}
          >
            <Layers className="w-4 h-4" />
            Quick-Add Catalog
          </button>
          <button
            onClick={() => setTab("custom")}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer flex items-center gap-2 ${
              tab === "custom"
                ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                : "text-slate-400 hover:text-white bg-white/5 border border-transparent"
            }`}
          >
            <Plus className="w-4 h-4" />
            Custom Non-Steam Game / App
          </button>
        </div>

        {error && (
          <div className="mx-6 mt-3 rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-2 text-xs text-rose-300">
            {error}
          </div>
        )}

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1">
          {tab === "catalog" ? (
            <div className="space-y-4">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search Roblox, Minecraft, Epic Games, Steam, Riot..."
                  className="w-full rounded-xl bg-slate-950/80 border border-white/10 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredCatalog.map((preset) => {
                  const alreadyAdded = existingSlugs.has(preset.slug);
                  const isAdding = addingSlug === preset.slug;
                  return (
                    <div
                      key={preset.slug}
                      className="rounded-xl bg-slate-950/70 border border-white/10 p-4 flex flex-col justify-between gap-3 hover:border-cyan-500/30 transition"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div
                            className="w-11 h-11 rounded-xl flex items-center justify-center font-black text-xs text-white shrink-0 shadow-lg"
                            style={{
                              background: `linear-gradient(135deg, ${preset.accentColor}, #0f172a)`,
                            }}
                          >
                            {PLATFORM_META[preset.platform]?.short || "APP"}
                          </div>
                          <div>
                            <h3 className="font-semibold text-sm text-white">
                              {preset.title}
                            </h3>
                            <span className="inline-block text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/10 text-slate-300 mt-0.5">
                              {preset.badge}
                            </span>
                          </div>
                        </div>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">
                        {preset.description}
                      </p>
                      <div className="flex items-center justify-between pt-1">
                        <code className="text-[10px] text-slate-500 truncate max-w-[160px]">
                          {preset.launchUri}
                        </code>
                        <button
                          disabled={alreadyAdded || isAdding}
                          onClick={() => addFromPreset(preset)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                            alreadyAdded
                              ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 cursor-default"
                              : "bg-cyan-500 hover:bg-cyan-400 text-slate-950"
                          }`}
                        >
                          {isAdding ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : alreadyAdded ? (
                            <>
                              <Check className="w-3.5 h-3.5" /> In Library
                            </>
                          ) : (
                            <>
                              <Plus className="w-3.5 h-3.5" /> Add
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <form onSubmit={handleCustomSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Game or Launcher Name *
                  </label>
                  <input
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Geometry Dash, Prism Launcher, Elden Ring"
                    className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Type
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: "GAME", label: "Game", icon: Gamepad2 },
                        { id: "LAUNCHER", label: "Launcher", icon: Layers },
                        { id: "WEB_CLOUD", label: "Web/Cloud", icon: Globe },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setCategory(opt.id)}
                        className={`py-2 px-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1 border transition cursor-pointer ${
                          category === opt.id
                            ? "bg-cyan-500/20 text-cyan-300 border-cyan-500/40"
                            : "bg-slate-950/70 text-slate-400 border-white/10 hover:text-white"
                        }`}
                      >
                        <opt.icon className="w-3.5 h-3.5" />
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Platform / Store
                  </label>
                  <select
                    value={platform}
                    onChange={(e) => setPlatform(e.target.value as GamePlatform)}
                    className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400"
                  >
                    {Object.entries(PLATFORM_META).map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Linked Account / Profile
                  </label>
                  <select
                    value={linkedAccountId}
                    onChange={(e) => setLinkedAccountId(e.target.value)}
                    className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400"
                  >
                    <option value="">None (link later)</option>
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.accountLabel} ({acc.handle} • {acc.platform})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Launch URI or Web URL
                  </label>
                  <input
                    value={launchUri}
                    onChange={(e) => setLaunchUri(e.target.value)}
                    placeholder="roblox-player:// or steam://rungameid/... or https://..."
                    className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Local Executable Path (for Companion)
                  </label>
                  <input
                    value={executablePath}
                    onChange={(e) => setExecutablePath(e.target.value)}
                    placeholder="C:\Games\MyGame\game.exe"
                    className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Save Folder Path (for Cloud Saves)
                  </label>
                  <input
                    value={savePath}
                    onChange={(e) => setSavePath(e.target.value)}
                    placeholder="%APPDATA%\.minecraft\saves or ~/.local/share/..."
                    className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Extra Launch Arguments
                  </label>
                  <input
                    value={launchArgs}
                    onChange={(e) => setLaunchArgs(e.target.value)}
                    placeholder="--fullscreen --profile Main"
                    className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Cover Image URL (optional)
                  </label>
                  <input
                    value={coverUrl}
                    onChange={(e) => setCoverUrl(e.target.value)}
                    placeholder="https://example.com/cover.jpg"
                    className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Accent Glow Color
                  </label>
                  <div className="flex items-center gap-2 pt-1.5">
                    {ACCENT_SWATCHES.map((swatch) => (
                      <button
                        key={swatch}
                        type="button"
                        onClick={() => setAccentColor(swatch)}
                        className={`w-7 h-7 rounded-full transition cursor-pointer ${
                          accentColor === swatch
                            ? "ring-2 ring-white ring-offset-2 ring-offset-slate-950 scale-110"
                            : "opacity-75 hover:opacity-100"
                        }`}
                        style={{ backgroundColor: swatch }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Notes / Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional notes, server IP, or launch reminders..."
                  className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2 text-sm text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSyncSaves}
                  onChange={(e) => setAutoSyncSaves(e.target.checked)}
                  className="accent-cyan-400"
                />
                Automatically sync Cloud Saves before & after play on paired
                devices
              </label>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-sm text-slate-300 hover:bg-white/10 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-gradient-to-r from-cyan-500 to-blue-600 hover:brightness-110 text-white flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  Save to Library
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
