"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  Folder,
  FolderOpen,
  Gamepad2,
  Globe,
  HardDrive,
  Laptop,
  Layers,
  Link2,
  Loader2,
  Monitor,
  Plus,
  RefreshCw,
  Search,
  Terminal,
  X,
} from "lucide-react";
import { PLATFORM_META, type GameCategory, type GamePlatform } from "@/lib/catalog";
import {
  buildCompanionCommand,
  detectBrowserPlatform,
  downloadCompanionLauncher,
  getPlatformGuide,
  type CompanionPlatform,
} from "@/lib/companion-setup";
import type { DeviceDTO, GameDTO, LinkedAccountDTO } from "@/lib/types";

interface DetectedProgram {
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

interface BrowseEntry {
  name: string;
  fullPath: string;
  isDirectory: boolean;
  isExecutable: boolean;
  sizeBytes: number;
  ext: string;
}

interface AddGameModalProps {
  existingGames: GameDTO[];
  accounts: LinkedAccountDTO[];
  devices: DeviceDTO[];
  isLocalhost: boolean;
  initialSourceDeviceId: string | null;
  onClose: () => void;
  onAddedMany: (games: GameDTO[]) => void;
  onDevicesChanged: () => void;
}

type ModalView = "list" | "browse" | "manual";

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function cleanFileTitle(fileName: string): string {
  return fileName
    .replace(/\.(exe|appimage|sh|desktop|bat|cmd|bin|run|x86_64|app|lnk)$/i, "")
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

export function AddGameModal({
  existingGames,
  accounts,
  devices,
  isLocalhost,
  initialSourceDeviceId,
  onClose,
  onAddedMany,
  onDevicesChanged,
}: AddGameModalProps) {
  const [view, setView] = useState<ModalView>("list");

  // Which computer are we scanning? "LOCAL" is ONLY allowed when accessed from localhost!
  const defaultSource = useMemo(() => {
    if (initialSourceDeviceId && devices.some((d) => d.id === initialSourceDeviceId)) {
      return initialSourceDeviceId;
    }
    if (isLocalhost) return "LOCAL";
    const onlineDev = devices.find(
      (d) => d.status === "ONLINE" || d.status === "IN_GAME"
    );
    return onlineDev?.id || devices[0]?.id || "PAIR_NEW";
  }, [initialSourceDeviceId, isLocalhost, devices]);

  const [sourceDeviceId, setSourceDeviceId] = useState<string>(defaultSource);

  // Quick inline pair-new-computer state (for when user opens VORTEX on a new PC)
  const [newPcName, setNewPcName] = useState("");
  const [newPcPlatform, setNewPcPlatform] = useState<CompanionPlatform>(
    "WINDOWS"
  );
  const [pairingLoading, setPairingLoading] = useState(false);
  const [pairedDeviceInfo, setPairedDeviceInfo] = useState<{
    name: string;
    token: string;
    platform: CompanionPlatform;
    origin: string;
  } | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);

  useEffect(() => {
    setNewPcPlatform(detectBrowserPlatform());
  }, []);

  // Installed apps list state
  const [programs, setPrograms] = useState<DetectedProgram[]>([]);
  const [loadingApps, setLoadingApps] = useState(false);
  const [search, setSearch] = useState("");
  const [onlyGamesFilter, setOnlyGamesFilter] = useState(false);
  const [sortAsc, setSortAsc] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Browse files state
  const [currentDir, setCurrentDir] = useState("");
  const [parentDir, setParentDir] = useState<string | null>(null);
  const [quickPlaces, setQuickPlaces] = useState<
    Array<{ label: string; path: string }>
  >([]);
  const [entries, setEntries] = useState<BrowseEntry[]>([]);
  const [loadingDir, setLoadingDir] = useState(false);
  const [browseError, setBrowseError] = useState<string | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  const [onlyExecutables, setOnlyExecutables] = useState(false);
  const [pathInput, setPathInput] = useState("");
  const [selectedFile, setSelectedFile] = useState<BrowseEntry | null>(null);

  // Manual / URL form state
  const [manualTitle, setManualTitle] = useState("");
  const [manualCategory, setManualCategory] = useState<GameCategory>("GAME");
  const [manualPlatform, setManualPlatform] = useState<GamePlatform>("CUSTOM");
  const [manualUri, setManualUri] = useState("");
  const [manualExe, setManualExe] = useState("");
  const [manualArgs, setManualArgs] = useState("");
  const [manualSavePath, setManualSavePath] = useState("");
  const [manualAccountId, setManualAccountId] = useState("");

  const activeDevice = useMemo(
    () => devices.find((d) => d.id === sourceDeviceId) || null,
    [devices, sourceDeviceId]
  );

  const existingTitleSet = useMemo(
    () => new Set(existingGames.map((g) => g.title.toLowerCase())),
    [existingGames]
  );

  const loadProgramsForSource = useCallback(async (sourceId: string) => {
    setError(null);
    setSelectedIds(new Set());

    if (sourceId === "PAIR_NEW") {
      setPrograms([]);
      setLoadingApps(false);
      return;
    }

    setLoadingApps(true);
    try {
      const endpoint =
        sourceId === "LOCAL"
          ? "/api/system/apps"
          : `/api/devices/${sourceId}/apps`;

      const res = await fetch(endpoint);
      const data = await res.json();
      if (!res.ok) {
        setPrograms([]);
        setError(data.error || "Could not load installed programs");
        return;
      }
      setPrograms(data.programs || []);
    } catch {
      setError("Failed to scan installed programs.");
    } finally {
      setLoadingApps(false);
    }
  }, []);

  useEffect(() => {
    loadProgramsForSource(sourceDeviceId);
  }, [sourceDeviceId, loadProgramsForSource]);

  const loadDirectory = useCallback(
    async (dir?: string, hiddenOverride?: boolean) => {
      setLoadingDir(true);
      setBrowseError(null);
      setSelectedFile(null);

      const useHidden = hiddenOverride ?? showHidden;

      try {
        if (sourceDeviceId === "LOCAL") {
          const params = new URLSearchParams();
          if (dir) params.set("dir", dir);
          if (useHidden) params.set("hidden", "true");
          const res = await fetch(`/api/system/browse?${params.toString()}`);
          const data = await res.json();
          if (!res.ok) {
            setBrowseError(data.error || "Cannot open folder");
            return;
          }
          setCurrentDir(data.currentDir);
          setPathInput(data.currentDir);
          setParentDir(data.parentDir);
          setQuickPlaces(data.quickPlaces || []);
          setEntries(data.entries || []);
          return;
        }

        if (sourceDeviceId === "PAIR_NEW") {
          setBrowseError("Pair this computer first to browse its folders.");
          return;
        }

        // Remote paired PC Browse via Companion Agent!
        const createRes = await fetch(`/api/devices/${sourceDeviceId}/browse`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            dir: dir || null,
            showHidden: useHidden,
          }),
        });
        const createData = await createRes.json();
        if (!createRes.ok) {
          setBrowseError(createData.error || "Device is offline");
          return;
        }

        const requestId: string = createData.requestId;
        // Poll until companion answers (up to ~15s)
        for (let attempt = 0; attempt < 25; attempt++) {
          await new Promise((r) => setTimeout(r, 600));
          const pollRes = await fetch(
            `/api/devices/${sourceDeviceId}/browse?requestId=${encodeURIComponent(requestId)}`
          );
          const pollData = await pollRes.json();
          if (pollData.status === "COMPLETED" && pollData.data) {
            setCurrentDir(pollData.data.currentDir);
            setPathInput(pollData.data.currentDir);
            setParentDir(pollData.data.parentDir);
            setQuickPlaces(pollData.data.quickPlaces || []);
            setEntries(pollData.data.entries || []);
            return;
          }
          if (pollData.status === "FAILED") {
            setBrowseError(pollData.error || "Could not read folder on device");
            return;
          }
        }
        setBrowseError(
          "Timed out waiting for that computer's VORTEX Companion. Make sure it's running."
        );
      } catch {
        setBrowseError("Error reading folder contents.");
      } finally {
        setLoadingDir(false);
      }
    },
    [showHidden, sourceDeviceId]
  );

  function openBrowseView() {
    setView("browse");
    loadDirectory(undefined);
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handlePickBrowsedFile(entry: BrowseEntry) {
    const prog: DetectedProgram = {
      id: `browsed:${entry.fullPath}`,
      name: cleanFileTitle(entry.name),
      location: entry.fullPath,
      executablePath: entry.fullPath,
      launchArgs: null,
      category: "GAME",
      platform: "CUSTOM",
      isGameHint: true,
      source: "Browsed",
    };

    setPrograms((prev) => {
      if (prev.some((p) => p.id === prog.id)) return prev;
      return [prog, ...prev];
    });
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.add(prog.id);
      return next;
    });
    setOnlyGamesFilter(false);
    setSearch("");
    setView("list");
  }

  async function handleQuickPair(e: React.FormEvent) {
    e.preventDefault();
    if (!newPcName.trim()) return;
    setPairingLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/devices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newPcName.trim(),
          platform: newPcPlatform,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not pair device");
        return;
      }
      const origin =
        typeof window !== "undefined"
          ? window.location.origin
          : process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
      setPairedDeviceInfo({
        name: data.device.name,
        token: data.device.pairingToken,
        platform: newPcPlatform,
        origin,
      });
      setNewPcName("");
      onDevicesChanged();
      setSourceDeviceId(data.device.id);
    } finally {
      setPairingLoading(false);
    }
  }

  const visiblePrograms = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = programs.filter((p) => {
      if (onlyGamesFilter && !p.isGameHint && p.source !== "Browsed") {
        return false;
      }
      if (q) {
        return (
          p.name.toLowerCase().includes(q) ||
          p.location.toLowerCase().includes(q) ||
          p.executablePath.toLowerCase().includes(q)
        );
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (a.source === "Browsed" && b.source !== "Browsed") return -1;
      if (b.source === "Browsed" && a.source !== "Browsed") return 1;
      const cmp = a.name.localeCompare(b.name, undefined, {
        sensitivity: "base",
      });
      return sortAsc ? cmp : -cmp;
    });
  }, [programs, search, onlyGamesFilter, sortAsc]);

  const visibleEntries = useMemo(() => {
    return entries.filter((e) => {
      if (e.isDirectory) return true;
      if (onlyExecutables && !e.isExecutable) return false;
      return true;
    });
  }, [entries, onlyExecutables]);

  async function handleAddSelected() {
    if (selectedIds.size === 0) return;
    setSubmitting(true);
    setError(null);

    try {
      const toAdd = programs.filter((p) => selectedIds.has(p.id));
      const created: GameDTO[] = [];

      for (const prog of toAdd) {
        const meta =
          PLATFORM_META[prog.platform as GamePlatform] || PLATFORM_META.CUSTOM;
        const matchingAccount = accounts.find(
          (a) => a.platform === prog.platform
        );

        const res = await fetch("/api/games", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: prog.name,
            category: prog.category,
            platform: prog.platform,
            accentColor: meta.color,
            launchUri: prog.launchUri || null,
            executablePath: prog.executablePath,
            launchArgs: prog.launchArgs,
            linkedAccountId: matchingAccount?.id || null,
            autoSyncSaves: true,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.game) {
            // Also bind per-device executable path if added from a specific paired computer
            if (sourceDeviceId !== "LOCAL" && sourceDeviceId !== "PAIR_NEW") {
              await fetch(`/api/games/${data.game.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  deviceConfig: {
                    deviceId: sourceDeviceId,
                    executablePath: prog.executablePath,
                    isInstalled: true,
                  },
                }),
              }).catch(() => {});
            }
            created.push(data.game);
          }
        }
      }

      if (created.length === 0) {
        setError("Failed to add selected programs.");
        return;
      }

      onAddedMany(created);
      onClose();
    } catch {
      setError("Network error while adding selected programs.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const meta = PLATFORM_META[manualPlatform] || PLATFORM_META.CUSTOM;
      const res = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: manualTitle,
          category: manualCategory,
          platform: manualPlatform,
          accentColor: meta.color,
          launchUri: manualUri || null,
          executablePath: manualExe || null,
          launchArgs: manualArgs || null,
          savePath: manualSavePath || null,
          linkedAccountId: manualAccountId || null,
          autoSyncSaves: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to add game");
        return;
      }
      onAddedMany([data.game]);
      onClose();
    } catch {
      setError("Network error while adding game.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="glass-panel w-full max-w-3xl h-[85vh] max-h-[740px] flex flex-col rounded-2xl overflow-hidden shadow-2xl border border-white/15">
        {/* Header */}
        <div className="flex items-start justify-between px-6 py-4 border-b border-white/10 bg-slate-950/60">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              {(view === "browse" || view === "manual") && (
                <button
                  onClick={() => setView("list")}
                  className="p-1 -ml-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                  title="Back to program list"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
              {view === "browse"
                ? `Add New Game — Browse ${
                    sourceDeviceId === "LOCAL"
                      ? "This Computer"
                      : activeDevice?.name || "Device"
                  }`
                : view === "manual"
                  ? "Add New Game — Manual / Web Link"
                  : "Add New Game"}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {view === "browse"
                ? "Navigate to a game folder on this computer and pick its executable file."
                : view === "manual"
                  ? "Add a web/cloud game URL, protocol link, or custom path manually."
                  : "Select programs installed on this computer to add to your VORTEX Library, or click Browse... to pick a file."}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Computer Source Selector Bar */}
        {view !== "manual" && (
          <div className="px-6 py-2.5 bg-slate-950/40 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <Monitor className="w-3.5 h-3.5 text-cyan-400" />
              <span className="text-slate-400">Scanning computer:</span>
              <select
                value={sourceDeviceId}
                onChange={(e) => {
                  setSourceDeviceId(e.target.value);
                  setCurrentDir("");
                  setView("list");
                }}
                className="rounded-lg bg-slate-900 border border-white/10 px-2.5 py-1 text-xs font-semibold text-white focus:outline-none focus:border-cyan-400"
              >
                {isLocalhost && (
                  <option value="LOCAL">This Computer (Local)</option>
                )}
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.platform} • {d.status})
                  </option>
                ))}
                <option value="PAIR_NEW">+ Pair a New Computer...</option>
              </select>
            </div>

            {!isLocalhost && (
              <span className="text-[11px] text-cyan-300/90">
                Showing only the selected computer&apos;s own apps
              </span>
            )}
          </div>
        )}

        {pairedDeviceInfo && (() => {
          const guide = getPlatformGuide(pairedDeviceInfo.platform);
          const cmd = buildCompanionCommand(
            pairedDeviceInfo.origin,
            pairedDeviceInfo.token,
            pairedDeviceInfo.platform
          );
          return (
            <div className="mx-6 mt-3 rounded-xl bg-cyan-500/10 border border-cyan-400/35 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-cyan-100 flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-cyan-300" />
                  Run this in {guide.terminalName} on &ldquo;{pairedDeviceInfo.name}&rdquo;
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(cmd);
                      setCopiedCmd(true);
                      setTimeout(() => setCopiedCmd(false), 2000);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {copiedCmd ? (
                      <>
                        <Check className="w-3 h-3" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" /> Copy Command
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadCompanionLauncher({
                        serverOrigin: pairedDeviceInfo.origin,
                        token: pairedDeviceInfo.token,
                        deviceName: pairedDeviceInfo.name,
                        platform: pairedDeviceInfo.platform,
                      })
                    }
                    className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3 h-3 text-cyan-300" />
                    Launcher ({guide.launcherExt})
                  </button>
                </div>
              </div>
              <div className="text-[11px] text-slate-200 space-y-0.5">
                <p>
                  <strong>1.</strong> Need Node.js?{" "}
                  <a
                    href="https://nodejs.org/"
                    target="_blank"
                    rel="noreferrer"
                    className="text-cyan-300 underline inline-flex items-center gap-0.5"
                  >
                    Install free LTS here
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>{" "}
                  (skip if already installed).
                </p>
                <p>
                  <strong>2.</strong> Open <strong>{guide.terminalName}</strong>:{" "}
                  {guide.shortcutHint}.
                </p>
                <p>
                  <strong>3.</strong> Paste the command below ({guide.pasteHint}):
                </p>
              </div>
              <pre className="text-[11px] text-cyan-200 bg-slate-950/90 border border-white/10 rounded-lg p-2.5 overflow-x-auto select-all">
                {cmd}
              </pre>
              <p className="text-[10px] text-slate-300">
                Keep {guide.terminalName} open, then click the refresh button below
                to see this computer&apos;s installed games &amp; folders!
              </p>
            </div>
          );
        })()}

        {error && (
          <div className="mx-6 mt-3 rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-2 text-xs text-rose-300">
            {error}
          </div>
        )}

        {/* VIEW 1: STEAM-STYLE INSTALLED APPS LIST (OR PAIR NEW PC) */}
        {view === "list" && sourceDeviceId === "PAIR_NEW" && (
          <div className="p-6 overflow-y-auto flex-1 flex items-center justify-center">
            <form
              onSubmit={handleQuickPair}
              className="w-full max-w-md rounded-2xl bg-slate-950/70 border border-white/10 p-6 space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-300">
                  <Laptop className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Connect This Computer to VORTEX
                  </h3>
                  <p className="text-xs text-slate-400">
                    So VORTEX scans <strong>this</strong> computer&apos;s apps
                    and files (not your other PC).
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Computer Name *
                </label>
                <input
                  required
                  value={newPcName}
                  onChange={(e) => setNewPcName(e.target.value)}
                  placeholder="e.g. School Laptop, Living Room PC"
                  className="w-full rounded-xl bg-slate-900 border border-white/10 px-3.5 py-2 text-sm text-white"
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
                      onClick={() => setNewPcPlatform(os)}
                      className={`py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                        newPcPlatform === os
                          ? "bg-cyan-500/20 text-cyan-300 border-cyan-400/50"
                          : "bg-slate-900 text-slate-400 border-white/10"
                      }`}
                    >
                      {os}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={pairingLoading}
                className="w-full py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {pairingLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                Pair This Computer
              </button>

              <div className="pt-2 border-t border-white/10 flex justify-between items-center text-[11px] text-slate-400">
                <span>Adding a browser/cloud game instead?</span>
                <button
                  type="button"
                  onClick={() => setView("manual")}
                  className="text-cyan-300 hover:underline font-semibold cursor-pointer"
                >
                  Manual / URL →
                </button>
              </div>
            </form>
          </div>
        )}

        {view === "list" && sourceDeviceId !== "PAIR_NEW" && (
          <>
            {/* Search & Filter Row */}
            <div className="px-6 pt-3.5 pb-2.5 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    autoFocus
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search list..."
                    className="w-full rounded-xl bg-slate-950/90 border border-white/10 pl-10 pr-4 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <div className="flex items-center rounded-xl bg-slate-950/80 border border-white/10 p-0.5">
                  <button
                    type="button"
                    onClick={() => setOnlyGamesFilter(false)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      !onlyGamesFilter
                        ? "bg-white/10 text-white"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    All Apps
                  </button>
                  <button
                    type="button"
                    onClick={() => setOnlyGamesFilter(true)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      onlyGamesFilter
                        ? "bg-cyan-500/20 text-cyan-200"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    Games &amp; Launchers
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => loadProgramsForSource(sourceDeviceId)}
                  disabled={loadingApps}
                  className="p-2 rounded-xl bg-slate-950/80 border border-white/10 text-slate-400 hover:text-white transition cursor-pointer"
                  title="Rescan installed apps"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${loadingApps ? "animate-spin" : ""}`}
                  />
                </button>
              </div>
            </div>

            {/* Table Header */}
            <div className="mx-6 rounded-t-xl bg-slate-950/90 border border-white/10 border-b-0 grid grid-cols-12 items-center px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-400 select-none">
              <div className="col-span-6 flex items-center gap-2 pl-7">
                <button
                  type="button"
                  onClick={() => setSortAsc((s) => !s)}
                  className="inline-flex items-center gap-1 hover:text-white transition cursor-pointer"
                >
                  Program
                  {sortAsc ? (
                    <ChevronUp className="w-3.5 h-3.5 text-cyan-400" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 text-cyan-400" />
                  )}
                </button>
              </div>
              <div className="col-span-6 flex items-center justify-between">
                <span>Location</span>
                <span className="text-[10px] font-normal normal-case text-slate-500">
                  {visiblePrograms.length} found
                </span>
              </div>
            </div>

            {/* Scrollable Program Rows */}
            <div className="mx-6 flex-1 overflow-y-auto rounded-b-xl bg-slate-950/60 border border-white/10 divide-y divide-white/5">
              {loadingApps ? (
                <div className="h-full flex flex-col items-center justify-center gap-2 text-slate-400 text-sm py-12">
                  <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
                  Scanning installed programs...
                </div>
              ) : visiblePrograms.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center gap-3 text-center px-6 py-12">
                  <FolderOpen className="w-10 h-10 text-slate-600" />
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-slate-200">
                      {activeDevice && activeDevice.status === "OFFLINE"
                        ? `${activeDevice.name} hasn't reported its apps yet`
                        : "Can't find your game in this list?"}
                    </p>
                    <p className="text-xs text-slate-400 max-w-sm">
                      {activeDevice && activeDevice.status === "OFFLINE"
                        ? `Start the VORTEX Companion on ${activeDevice.name} and click the refresh button to load its installed apps.`
                        : "Click Browse... below to open your folders and pick the game file directly, or use Manual / URL for web games."}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={openBrowseView}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/15 text-white cursor-pointer"
                  >
                    Browse Files...
                  </button>
                </div>
              ) : (
                visiblePrograms.map((prog) => {
                  const checked = selectedIds.has(prog.id);
                  const alreadyInLib = existingTitleSet.has(
                    prog.name.toLowerCase()
                  );
                  const meta =
                    PLATFORM_META[prog.platform as GamePlatform] ||
                    PLATFORM_META.CUSTOM;

                  return (
                    <div
                      key={prog.id}
                      onClick={() => toggleSelect(prog.id)}
                      className={`grid grid-cols-12 items-center px-3 py-2.5 text-sm cursor-pointer transition select-none ${
                        checked
                          ? "bg-cyan-500/15 hover:bg-cyan-500/20"
                          : "hover:bg-white/5"
                      }`}
                    >
                      <div className="col-span-6 flex items-center gap-2.5 min-w-0 pr-3">
                        <div
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition ${
                            checked
                              ? "bg-cyan-400 border-cyan-400 text-slate-950"
                              : "border-slate-600 bg-slate-900"
                          }`}
                        >
                          {checked && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                        <div
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-[10px] font-black text-white shrink-0"
                          style={{
                            background: `linear-gradient(135deg, ${meta.color}, #0f172a)`,
                          }}
                        >
                          {prog.category === "LAUNCHER" ? (
                            <Layers className="w-3.5 h-3.5" />
                          ) : prog.isGameHint ? (
                            <Gamepad2 className="w-3.5 h-3.5" />
                          ) : (
                            prog.name.slice(0, 2).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0 flex items-center gap-1.5">
                          <span className="font-medium text-slate-100 truncate">
                            {prog.name}
                          </span>
                          {prog.source === "Browsed" && (
                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-300 shrink-0">
                              Browsed
                            </span>
                          )}
                          {alreadyInLib && (
                            <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 shrink-0">
                              Added
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="col-span-6 text-xs text-slate-400 font-mono truncate">
                        {prog.location}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 flex flex-wrap items-center justify-between gap-3 bg-slate-950/40 mt-3 border-t border-white/10">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={openBrowseView}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/15 text-white border border-white/10 flex items-center gap-1.5 transition cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-cyan-400" />
                  Browse...
                </button>
                <button
                  type="button"
                  onClick={() => setView("manual")}
                  className="px-3.5 py-2 rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-white/10 flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5 text-slate-400" />
                  Manual / URL
                </button>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={selectedIds.size === 0 || submitting}
                  onClick={handleAddSelected}
                  className={`px-5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition ${
                    selectedIds.size > 0
                      ? "bg-gradient-to-r from-cyan-400 to-blue-500 hover:brightness-110 text-slate-950 shadow-lg shadow-cyan-500/20 cursor-pointer"
                      : "bg-white/5 text-slate-500 border border-white/5 cursor-not-allowed"
                  }`}
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Add Selected Programs
                  {selectedIds.size > 0 ? ` (${selectedIds.size})` : ""}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 text-slate-300 transition cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          </>
        )}

        {/* VIEW 2: REAL PER-COMPUTER FILE & FOLDER BROWSER */}
        {view === "browse" && (
          <>
            <div className="px-6 pt-3.5 pb-3 space-y-2.5 border-b border-white/10">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!parentDir || loadingDir}
                  onClick={() => parentDir && loadDirectory(parentDir)}
                  className="p-2 rounded-xl bg-slate-950/80 border border-white/10 text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer"
                  title="Up one folder"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    loadDirectory(pathInput);
                  }}
                  className="flex-1 flex gap-2"
                >
                  <input
                    value={pathInput}
                    onChange={(e) => setPathInput(e.target.value)}
                    className="flex-1 rounded-xl bg-slate-950/90 border border-white/10 px-3.5 py-2 text-xs font-mono text-white focus:outline-none focus:border-cyan-400"
                    placeholder="/home/..."
                  />
                  <button
                    type="submit"
                    className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
                  >
                    Go
                  </button>
                </form>
                <button
                  type="button"
                  onClick={() => {
                    const next = !showHidden;
                    setShowHidden(next);
                    loadDirectory(currentDir, next);
                  }}
                  className={`p-2 rounded-xl border text-xs transition cursor-pointer ${
                    showHidden
                      ? "bg-cyan-500/20 border-cyan-500/40 text-cyan-200"
                      : "bg-slate-950/80 border-white/10 text-slate-400 hover:text-white"
                  }`}
                  title={showHidden ? "Hide hidden folders" : "Show hidden folders"}
                >
                  {showHidden ? (
                    <Eye className="w-4 h-4" />
                  ) : (
                    <EyeOff className="w-4 h-4" />
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {quickPlaces.map((place) => (
                    <button
                      key={`${place.label}-${place.path}`}
                      type="button"
                      onClick={() => loadDirectory(place.path)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 transition cursor-pointer ${
                        currentDir === place.path
                          ? "bg-cyan-500/20 text-cyan-200 border border-cyan-500/40"
                          : "bg-white/5 text-slate-300 hover:bg-white/10 border border-transparent"
                      }`}
                    >
                      <HardDrive className="w-3 h-3" />
                      {place.label}
                    </button>
                  ))}
                </div>

                <label className="flex items-center gap-1.5 text-[11px] text-slate-400 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={onlyExecutables}
                    onChange={(e) => setOnlyExecutables(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  Executables only
                </label>
              </div>
            </div>

            {browseError && (
              <div className="mx-6 mt-3 rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-2 text-xs text-rose-300">
                {browseError}
              </div>
            )}

            <div className="flex-1 overflow-y-auto px-6 py-2">
              {loadingDir ? (
                <div className="h-full flex items-center justify-center gap-2 text-slate-400 text-sm">
                  <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
                  {sourceDeviceId === "LOCAL"
                    ? "Loading folder..."
                    : `Reading folder on ${activeDevice?.name || "device"}...`}
                </div>
              ) : visibleEntries.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-500 text-xs py-10">
                  This folder has no matching files.
                </div>
              ) : (
                <div className="divide-y divide-white/5 rounded-xl border border-white/10 bg-slate-950/60 overflow-hidden">
                  {visibleEntries.map((entry) => {
                    const isPicked = selectedFile?.fullPath === entry.fullPath;
                    return (
                      <div
                        key={entry.fullPath}
                        onClick={() => {
                          if (entry.isDirectory) {
                            loadDirectory(entry.fullPath);
                          } else {
                            setSelectedFile(entry);
                          }
                        }}
                        onDoubleClick={() => {
                          if (!entry.isDirectory) {
                            handlePickBrowsedFile(entry);
                          }
                        }}
                        className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm cursor-pointer transition select-none ${
                          isPicked
                            ? "bg-cyan-500/20 text-white"
                            : "hover:bg-white/5 text-slate-200"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {entry.isDirectory ? (
                            <Folder className="w-4 h-4 text-amber-400 shrink-0" />
                          ) : (
                            <FileCode2
                              className={`w-4 h-4 shrink-0 ${
                                entry.isExecutable
                                  ? "text-cyan-400"
                                  : "text-slate-500"
                              }`}
                            />
                          )}
                          <span className="truncate font-medium">
                            {entry.name}
                          </span>
                          {entry.isExecutable && (
                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 shrink-0">
                              App / Exec
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-500 shrink-0 font-mono">
                          {entry.isDirectory
                            ? "Folder"
                            : formatSize(entry.sizeBytes)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-white/10 bg-slate-950/40 flex items-center justify-between gap-3">
              <div className="text-xs text-slate-400 truncate">
                {selectedFile ? (
                  <>
                    Selected:{" "}
                    <span className="text-cyan-300 font-mono">
                      {selectedFile.name}
                    </span>
                  </>
                ) : (
                  "Click a folder to open it, or select a game executable file."
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setView("list")}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={!selectedFile}
                  onClick={() =>
                    selectedFile && handlePickBrowsedFile(selectedFile)
                  }
                  className={`px-5 py-2 rounded-xl text-xs font-bold transition ${
                    selectedFile
                      ? "bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 hover:brightness-110 cursor-pointer"
                      : "bg-white/5 text-slate-500 cursor-not-allowed"
                  }`}
                >
                  Select File
                </button>
              </div>
            </div>
          </>
        )}

        {/* VIEW 3: MANUAL / WEB GAME URL FORM */}
        {view === "manual" && (
          <form
            onSubmit={handleManualSubmit}
            className="p-6 overflow-y-auto flex-1 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Game Name *
                </label>
                <input
                  required
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  placeholder="Enter game or launcher name"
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
                      onClick={() => setManualCategory(opt.id)}
                      className={`py-2 px-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1 border transition cursor-pointer ${
                        manualCategory === opt.id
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
                  Launch URI or Web URL
                </label>
                <input
                  value={manualUri}
                  onChange={(e) => setManualUri(e.target.value)}
                  placeholder="https://... or protocol://..."
                  className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Executable Path (optional)
                </label>
                <input
                  value={manualExe}
                  onChange={(e) => setManualExe(e.target.value)}
                  placeholder="/path/to/game"
                  className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Platform
                </label>
                <select
                  value={manualPlatform}
                  onChange={(e) =>
                    setManualPlatform(e.target.value as GamePlatform)
                  }
                  className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2.5 text-sm text-white"
                >
                  {Object.entries(PLATFORM_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Linked Account
                </label>
                <select
                  value={manualAccountId}
                  onChange={(e) => setManualAccountId(e.target.value)}
                  className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2.5 text-sm text-white"
                >
                  <option value="">None</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.accountLabel} ({a.handle})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Save Folder Path (for Cloud Saves)
                </label>
                <input
                  value={manualSavePath}
                  onChange={(e) => setManualSavePath(e.target.value)}
                  placeholder="~/.local/share/..."
                  className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2.5 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Launch Arguments
                </label>
                <input
                  value={manualArgs}
                  onChange={(e) => setManualArgs(e.target.value)}
                  placeholder="--fullscreen"
                  className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2.5 text-sm text-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-4 border-t border-white/10">
              <button
                type="button"
                onClick={() => setView("list")}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-cyan-400 to-blue-500 hover:brightness-110 text-slate-950 flex items-center gap-2 cursor-pointer"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Add New Game
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
