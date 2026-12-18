"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  Clock,
  Cloud,
  ExternalLink,
  Gamepad2,
  Globe,
  Laptop,
  Layers,
  LogOut,
  Menu,
  MessageSquare,
  Play,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Shield,
  Smartphone,
  Star,
  Trash2,
  UserCheck,
  Users,
  Wifi,
  X,
} from "lucide-react";
import { PLATFORM_META, type GamePlatform } from "@/lib/catalog";
import type {
  CloudSaveDTO,
  DeviceDTO,
  GameDTO,
  LaunchJobDTO,
  LinkedAccountDTO,
  UserDTO,
} from "@/lib/types";
import { AccountsView } from "./AccountsView";
import { AddGameModal } from "./AddGameModal";
import { ChatsView } from "./ChatsView";
import { CloudSavesView } from "./CloudSavesView";
import { DevicesView } from "./DevicesView";
import { FriendsView } from "./FriendsView";
import { GameDetailModal } from "./GameDetailModal";
import { VortexLogo } from "./VortexLogo";

type NavSection =
  | "library"
  | "launchers"
  | "chats"
  | "friends"
  | "saves"
  | "accounts"
  | "devices";
type LibraryFilter = "ALL" | "GAME" | "LAUNCHER" | "WEB_CLOUD" | "FAVORITES";

interface VortexDashboardProps {
  user: UserDTO;
  isMobile: boolean;
  isLocalhost: boolean;
  onLogout: () => void;
}

export function VortexDashboard({
  user,
  isMobile,
  isLocalhost,
  onLogout,
}: VortexDashboardProps) {
  const [section, setSection] = useState<NavSection>("library");
  const [filter, setFilter] = useState<LibraryFilter>("ALL");
  const [search, setSearch] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [games, setGames] = useState<GameDTO[]>([]);
  const [accounts, setAccounts] = useState<LinkedAccountDTO[]>([]);
  const [devices, setDevices] = useState<DeviceDTO[]>([]);
  const [saves, setSaves] = useState<CloudSaveDTO[]>([]);
  const [jobs, setJobs] = useState<LaunchJobDTO[]>([]);
  const [loading, setLoading] = useState(true);

  // Target device: "DIRECT" means launch via browser/OS URI protocol directly on current device
  const [targetDeviceId, setTargetDeviceId] = useState<string>("DIRECT");

  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedGame, setSelectedGame] = useState<GameDTO | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [unreadChats, setUnreadChats] = useState<number>(0);
  const [pendingFriendRequests, setPendingFriendRequests] = useState<number>(0);
  const [chatTargetPeerId, setChatTargetPeerId] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    title: string;
    subtitle: string;
    tone: "info" | "success" | "error";
  } | null>(null);

  const showToast = useCallback(
    (title: string, subtitle: string, tone: "info" | "success" | "error" = "info") => {
      setToast({ title, subtitle, tone });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const fetchAll = useCallback(async () => {
    try {
      const [gRes, aRes, dRes, sRes, jRes, fRes] = await Promise.all([
        fetch("/api/games"),
        fetch("/api/accounts"),
        fetch("/api/devices"),
        fetch("/api/saves"),
        fetch("/api/jobs"),
        fetch("/api/friends"),
      ]);
      if (gRes.ok) {
        const d = await gRes.json();
        setGames(d.games || []);
      }
      if (aRes.ok) {
        const d = await aRes.json();
        setAccounts(d.accounts || []);
      }
      if (dRes.ok) {
        const d = await dRes.json();
        setDevices(d.devices || []);
      }
      if (sRes.ok) {
        const d = await sRes.json();
        setSaves(d.saves || []);
      }
      if (jRes.ok) {
        const d = await jRes.json();
        setJobs(d.jobs || []);
      }
      if (fRes.ok) {
        const d = await fRes.json();
        setUnreadChats(typeof d.totalUnread === "number" ? d.totalUnread : 0);
        const inc = Array.isArray(d.requests)
          ? d.requests.filter(
              (r: { direction?: string }) => r.direction === "INCOMING"
            ).length
          : 0;
        setPendingFriendRequests(inc);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // Poll devices & launch jobs every 6s for live Companion updates
  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        const [dRes, jRes, fRes] = await Promise.all([
          fetch("/api/devices"),
          fetch("/api/jobs"),
          fetch("/api/friends"),
        ]);
        if (dRes.ok) {
          const d = await dRes.json();
          setDevices(d.devices || []);
        }
        if (jRes.ok) {
          const d = await jRes.json();
          setJobs(d.jobs || []);
        }
        if (fRes.ok) {
          const d = await fRes.json();
          setUnreadChats(typeof d.totalUnread === "number" ? d.totalUnread : 0);
          const inc = Array.isArray(d.requests)
            ? d.requests.filter(
                (r: { direction?: string }) => r.direction === "INCOMING"
              ).length
            : 0;
          setPendingFriendRequests(inc);
        }
      } catch {
        // ignore transient errors
      }
    }, 6000);
    return () => clearInterval(interval);
  }, []);

  const onlineDevices = useMemo(
    () => devices.filter((d) => d.status === "ONLINE" || d.status === "IN_GAME"),
    [devices]
  );

  const filteredGames = useMemo(() => {
    return games.filter((g) => {
      if (section === "launchers" && g.category !== "LAUNCHER") return false;
      if (section === "library") {
        if (filter === "FAVORITES" && !g.isFavorite) return false;
        if (
          filter !== "ALL" &&
          filter !== "FAVORITES" &&
          g.category !== filter
        ) {
          return false;
        }
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        const matches =
          g.title.toLowerCase().includes(q) ||
          g.platform.toLowerCase().includes(q) ||
          (g.linkedAccount?.handle.toLowerCase().includes(q) ?? false);
        if (!matches) return false;
      }
      return true;
    });
  }, [games, section, filter, search]);

  const featuredGame = useMemo(() => {
    if (games.length === 0) return null;
    return (
      games.find((g) => g.isFavorite) ||
      games.find((g) => g.lastPlayedAt) ||
      games[0]
    );
  }, [games]);

  async function handleToggleFavorite(game: GameDTO) {
    const next = !game.isFavorite;
    setGames((prev) =>
      prev.map((g) => (g.id === game.id ? { ...g, isFavorite: next } : g))
    );
    await fetch(`/api/games/${game.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isFavorite: next }),
    });
  }

  async function handleDeleteGame(game: GameDTO) {
    setDeletingId(game.id);
    try {
      const res = await fetch(`/api/games/${game.id}`, { method: "DELETE" });
      if (!res.ok) {
        showToast("Delete failed", "Could not remove game from library.", "error");
        return;
      }
      setGames((prev) => prev.filter((g) => g.id !== game.id));
      if (selectedGame?.id === game.id) setSelectedGame(null);
      setConfirmDeleteId(null);
      showToast(
        `Deleted ${game.title}`,
        "Removed from your VORTEX library.",
        "info"
      );
    } catch {
      showToast("Delete failed", "Network error while deleting game.", "error");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleUpdateGame(game: GameDTO) {
    setUpdatingId(game.id);
    try {
      const res = await fetch(`/api/games/${game.id}/update`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deviceId: targetDeviceId === "DIRECT" ? null : targetDeviceId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(
          "Update failed",
          data.error || "Could not queue game update.",
          "error"
        );
        return;
      }
      if (data.job) {
        setJobs((prev) => [data.job, ...prev.slice(0, 24)]);
      }
      setGames((prev) =>
        prev.map((g) =>
          g.id === game.id
            ? {
                ...g,
                updateStatus: data.updateStatus,
                lastUpdateCheckAt: data.lastUpdateCheckAt,
              }
            : g
        )
      );
      if (selectedGame?.id === game.id) {
        setSelectedGame((prev) =>
          prev
            ? {
                ...prev,
                updateStatus: data.updateStatus,
                lastUpdateCheckAt: data.lastUpdateCheckAt,
              }
            : null
        );
      }
      showToast(
        isMobile ? `Update Queued: ${game.title}` : `Updating ${game.title}`,
        data.message || "Update request sent.",
        "success"
      );
    } catch {
      showToast("Update error", "Network error while requesting update.", "error");
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleLaunch(game: GameDTO, syncSavesBefore = true) {
    if (isMobile) {
      showToast(
        "Play on PC or Laptop",
        "Playing games is disabled on mobile. Tap Update Game instead to keep your library up to date.",
        "info"
      );
      return;
    }
    const isCompanion = targetDeviceId !== "DIRECT";
    const resolvedUri =
      game.launchUri ||
      game.launchArgs?.match(/[a-z][a-z0-9+.-]*:\/\/\S+/i)?.[0] ||
      null;
    const isWebUrl =
      game.category === "WEB_CLOUD" ||
      (resolvedUri && /^https?:\/\//i.test(resolvedUri));
    const hasLocalExe = Boolean(game.executablePath);

    // On another computer (non-localhost), prefer universal protocol URI (e.g. steam://rungameid/945360)
    // so the game launches on THAT computer rather than trying to run the host PC's local file path!
    const mode = isCompanion
      ? "COMPANION"
      : isWebUrl
        ? "WEB"
        : isLocalhost && hasLocalExe
          ? "LOCAL"
          : resolvedUri
            ? "PROTOCOL"
            : "LOCAL";

    try {
      const res = await fetch(`/api/games/${game.id}/launch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          deviceId: isCompanion ? targetDeviceId : null,
          syncSavesBefore,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast("Launch failed", data.error || "Could not dispatch launch", "error");
        return;
      }

      if (data.job) {
        setJobs((prev) => [data.job, ...prev.slice(0, 24)]);
      }

      setGames((prev) =>
        prev.map((g) =>
          g.id === game.id
            ? {
                ...g,
                launchCount: g.launchCount + 1,
                lastPlayedAt: new Date().toISOString(),
              }
            : g
        )
      );

      if (isCompanion) {
        const targetDev = devices.find((d) => d.id === targetDeviceId);
        showToast(
          `Dispatched ${game.title}`,
          `Queued on ${targetDev?.name || "paired device"}${
            game.linkedAccount ? ` (${game.linkedAccount.handle})` : ""
          }`,
          "success"
        );
      } else if (data.launchedLocally) {
        showToast(
          `Launching ${game.title}`,
          `Started ${data.command}${
            game.linkedAccount ? ` • Profile: ${game.linkedAccount.handle}` : ""
          }`,
          "success"
        );
      } else if (data.launchUri) {
        if (/^https?:\/\//i.test(data.launchUri)) {
          window.open(data.launchUri, "_blank", "noopener,noreferrer");
        } else {
          // Trigger OS registered URI protocol (e.g. roblox-player://, minecraft://, com.epicgames.launcher://, steam://)
          const link = document.createElement("a");
          link.href = data.launchUri;
          link.style.display = "none";
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        }
        showToast(
          `Launching ${game.title}`,
          `Opened ${data.launchUri}${
            game.linkedAccount ? ` • Profile: ${game.linkedAccount.handle}` : ""
          }`,
          "success"
        );
      } else {
        showToast(
          `${game.title} needs a launch target`,
          "Add a Launch URI or pair a PC with the VORTEX Companion to run local executables.",
          "info"
        );
      }
    } catch {
      showToast("Launch error", "Network error while launching game", "error");
    }
  }

  async function handleLogoutClick() {
    await fetch("/api/auth/logout", { method: "POST" });
    onLogout();
  }

  const navItems: Array<{
    id: NavSection;
    label: string;
    icon: typeof Gamepad2;
    badge?: number | string;
  }> = [
    { id: "library", label: "Library", icon: Gamepad2, badge: games.length },
    {
      id: "launchers",
      label: "Launchers",
      icon: Layers,
      badge: games.filter((g) => g.category === "LAUNCHER").length,
    },
    {
      id: "chats",
      label: "Chats",
      icon: MessageSquare,
      badge: unreadChats > 0 ? `${unreadChats} new` : "DM",
    },
    {
      id: "friends",
      label: "Add Friends",
      icon: Users,
      badge: pendingFriendRequests > 0 ? `${pendingFriendRequests} req` : "Find",
    },
    { id: "saves", label: "Cloud Saves", icon: Cloud, badge: saves.length },
    {
      id: "accounts",
      label: "Linked Accounts",
      icon: UserCheck,
      badge: accounts.length,
    },
    {
      id: "devices",
      label: "Devices & Companion",
      icon: Laptop,
      badge:
        onlineDevices.length > 0
          ? `${onlineDevices.length} on`
          : devices.length,
    },
  ];

  return (
    <div className="min-h-screen flex">
      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-68 shrink-0 glass-panel border-r border-white/10 flex flex-col justify-between transition-transform duration-200 ${
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="p-5 space-y-6 overflow-y-auto">
          {/* Brand */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <VortexLogo size={36} />
              <div>
                <h1 className="text-xl font-black tracking-wider bg-gradient-to-r from-cyan-300 via-sky-300 to-violet-400 bg-clip-text text-transparent">
                  VORTEX
                </h1>
                <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">
                  Cloud Game Hub
                </p>
              </div>
            </div>
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1.5 text-slate-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Nav Links */}
          <nav className="space-y-1">
            {navItems.map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setSection(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${
                    active
                      ? "bg-gradient-to-r from-cyan-500/20 to-blue-500/10 text-cyan-200 border border-cyan-500/30"
                      : "text-slate-400 hover:text-white hover:bg-white/5 border border-transparent"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <item.icon
                      className={`w-4 h-4 ${
                        active ? "text-cyan-400" : "text-slate-500"
                      }`}
                    />
                    {item.label}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      active
                        ? "bg-cyan-500/25 text-cyan-200"
                        : "bg-white/5 text-slate-400"
                    }`}
                  >
                    {item.badge}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Recent Launch Activity Mini-Feed */}
          <div className="pt-2 border-t border-white/10 space-y-2.5">
            <p className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 flex items-center gap-1.5 px-1">
              <Activity className="w-3.5 h-3.5 text-cyan-400" />
              Recent Launches
            </p>
            {jobs.length === 0 ? (
              <p className="text-xs text-slate-500 px-1">
                No launches yet. Click Play on any game to start!
              </p>
            ) : (
              <div className="space-y-1.5">
                {jobs.slice(0, 4).map((job) => (
                  <div
                    key={job.id}
                    className="rounded-xl bg-slate-950/60 border border-white/5 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-200 truncate">
                        {job.game?.title || "Game"}
                      </span>
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${
                          job.status === "RUNNING"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : job.status === "FAILED"
                              ? "bg-rose-500/20 text-rose-300"
                              : job.status === "QUEUED" ||
                                  job.status === "SYNCING_SAVES"
                                ? "bg-amber-500/20 text-amber-300"
                                : "bg-cyan-500/15 text-cyan-300"
                        }`}
                      >
                        {job.status.replace("_", " ")}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-500 truncate mt-0.5">
                      {job.message || job.mode}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Bottom User Profile */}
        <div className="p-4 border-t border-white/10 bg-slate-950/40">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs text-slate-950 shrink-0"
                style={{ backgroundColor: user.avatarColor || "#06b6d4" }}
              >
                {user.displayName.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate">
                  {user.displayName}
                </p>
                <p className="text-[11px] text-slate-400 truncate">
                  @{user.username}
                </p>
              </div>
            </div>
            <button
              onClick={handleLogoutClick}
              className="p-2 rounded-xl text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 transition cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 glass-panel border-b border-white/10 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-[200px]">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-white/5 text-slate-300 hover:text-white"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Roblox, Minecraft, Epic, or accounts..."
                className="w-full rounded-xl bg-slate-950/80 border border-white/10 pl-10 pr-4 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Launch / Update Target Picker */}
            {isMobile ? (
              devices.length > 0 && (
                <div className="flex items-center gap-2 rounded-xl bg-slate-950/80 border border-white/10 px-3 py-1.5">
                  <RefreshCw className="w-3.5 h-3.5 text-violet-400" />
                  <span className="text-[11px] text-slate-400 hidden sm:inline">
                    Update PC:
                  </span>
                  <select
                    value={targetDeviceId}
                    onChange={(e) => setTargetDeviceId(e.target.value)}
                    className="bg-transparent text-xs font-semibold text-white focus:outline-none cursor-pointer"
                  >
                    <option value="DIRECT" className="bg-slate-900">
                      Auto (Any Online PC)
                    </option>
                    {devices.map((d) => (
                      <option key={d.id} value={d.id} className="bg-slate-900">
                        {d.name} ({d.status})
                      </option>
                    ))}
                  </select>
                </div>
              )
            ) : (
              <div className="flex items-center gap-2 rounded-xl bg-slate-950/80 border border-white/10 px-3 py-1.5">
                <Wifi
                  className={`w-3.5 h-3.5 ${
                    targetDeviceId === "DIRECT"
                      ? "text-cyan-400"
                      : onlineDevices.some((d) => d.id === targetDeviceId)
                        ? "text-emerald-400"
                        : "text-amber-400"
                  }`}
                />
                <span className="text-[11px] text-slate-400 hidden sm:inline">
                  Launch on:
                </span>
                <select
                  value={targetDeviceId}
                  onChange={(e) => setTargetDeviceId(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-white focus:outline-none cursor-pointer"
                >
                  <option value="DIRECT" className="bg-slate-900">
                    This Device (Protocol / Web)
                  </option>
                  {devices.map((d) => (
                    <option key={d.id} value={d.id} className="bg-slate-900">
                      {d.name} ({d.status})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {isMobile ? (
              <div className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-cyan-500/10 text-cyan-200 border border-cyan-500/30 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-cyan-400" />
                Mobile Safe Mode
              </div>
            ) : (
              <button
                onClick={() => setShowAddModal(true)}
                className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-gradient-to-r from-cyan-500 via-sky-500 to-violet-600 hover:brightness-110 text-white shadow-lg shadow-cyan-500/20 flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add New Game
              </button>
            )}
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-8 max-w-7xl w-full mx-auto space-y-6">
          {(section === "library" || section === "launchers") && (
            <>
              {/* Featured Hero Banner */}
              {section === "library" && featuredGame && !search && (
                <div
                  className="relative rounded-3xl overflow-hidden border border-white/10 p-6 sm:p-8"
                  style={{
                    background: `radial-gradient(circle at 85% 20%, ${featuredGame.accentColor}44, transparent 55%), linear-gradient(135deg, rgba(14,20,36,0.95) 0%, rgba(8,12,22,0.98) 100%)`,
                  }}
                >
                  <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
                    <div className="space-y-3 max-w-2xl">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full bg-cyan-500/20 text-cyan-200 border border-cyan-500/30">
                          {isMobile
                            ? "Mobile Companion • Play on PC/Laptop"
                            : "Ready to Launch"}
                        </span>
                        {featuredGame.updateStatus === "UPDATE_QUEUED" && (
                          <span className="text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-200 border border-amber-500/40">
                            Update Queued
                          </span>
                        )}
                        <span className="text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full bg-white/10 text-slate-200">
                          {PLATFORM_META[featuredGame.platform as GamePlatform]
                            ?.label || featuredGame.platform}
                        </span>
                        {featuredGame.linkedAccount && (
                          <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 inline-flex items-center gap-1">
                            <UserCheck className="w-3 h-3" />
                            {featuredGame.linkedAccount.handle}
                          </span>
                        )}
                      </div>

                      <h2 className="text-3xl sm:text-4xl font-black text-white tracking-tight">
                        {featuredGame.title}
                      </h2>
                      <p className="text-sm text-slate-300 leading-relaxed line-clamp-2">
                        {featuredGame.description ||
                          "Synced to your VORTEX cloud library and ready for one-click launch across all your devices."}
                      </p>

                      <div className="flex items-center gap-4 text-xs text-slate-400 pt-1">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-cyan-400" />
                          {featuredGame.playtimeMinutes}m played
                        </span>
                        <span className="flex items-center gap-1">
                          <Cloud className="w-3.5 h-3.5 text-violet-400" />
                          {featuredGame._count?.cloudSaves ??
                            featuredGame.cloudSaves?.length ??
                            0}{" "}
                          cloud saves
                        </span>
                        <span>{featuredGame.launchCount} launches</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 flex-wrap">
                      {isMobile ? (
                        <button
                          disabled={updatingId === featuredGame.id}
                          onClick={() => handleUpdateGame(featuredGame)}
                          className="px-6 py-3.5 rounded-2xl font-bold text-sm bg-gradient-to-r from-violet-500 via-indigo-500 to-cyan-500 hover:brightness-110 active:scale-[0.98] text-white shadow-xl shadow-violet-500/25 flex items-center gap-2 transition cursor-pointer disabled:opacity-60"
                        >
                          <RefreshCw
                            className={`w-4 h-4 ${
                              updatingId === featuredGame.id
                                ? "animate-spin"
                                : ""
                            }`}
                          />
                          {featuredGame.updateStatus === "UPDATE_QUEUED"
                            ? "UPDATE QUEUED"
                            : "UPDATE GAME"}
                        </button>
                      ) : (
                        <>
                          <button
                            onClick={() =>
                              handleLaunch(
                                featuredGame,
                                featuredGame.autoSyncSaves
                              )
                            }
                            className="px-7 py-3.5 rounded-2xl font-bold text-sm bg-gradient-to-r from-cyan-400 via-sky-400 to-blue-500 hover:brightness-110 active:scale-[0.98] text-slate-950 shadow-xl shadow-cyan-500/30 flex items-center gap-2 transition cursor-pointer"
                          >
                            <Play className="w-5 h-5 fill-current" />
                            PLAY NOW
                          </button>
                          {featuredGame.updateStatus === "UPDATE_QUEUED" && (
                            <button
                              disabled={updatingId === featuredGame.id}
                              onClick={() => handleUpdateGame(featuredGame)}
                              className="px-4 py-3.5 rounded-2xl font-bold text-sm bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40 flex items-center gap-2 transition cursor-pointer"
                            >
                              <RefreshCw
                                className={`w-4 h-4 ${
                                  updatingId === featuredGame.id
                                    ? "animate-spin"
                                    : ""
                                }`}
                              />
                              Apply Update
                            </button>
                          )}
                        </>
                      )}
                      <button
                        onClick={() => setSelectedGame(featuredGame)}
                        className="px-4 py-3.5 rounded-2xl font-semibold text-sm bg-white/10 hover:bg-white/15 text-white border border-white/10 flex items-center gap-2 transition cursor-pointer"
                      >
                        <Settings2 className="w-4 h-4" />
                        Configure
                      </button>
                      {confirmDeleteId === featuredGame.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            disabled={deletingId === featuredGame.id}
                            onClick={() => handleDeleteGame(featuredGame)}
                            className="px-3.5 py-3.5 rounded-2xl font-bold text-xs bg-rose-500 hover:bg-rose-400 text-white transition cursor-pointer"
                          >
                            Confirm Delete
                          </button>
                          <button
                            onClick={() => setConfirmDeleteId(null)}
                            className="p-3.5 rounded-2xl bg-white/10 hover:bg-white/15 text-slate-300 cursor-pointer"
                            title="Cancel"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setConfirmDeleteId(featuredGame.id)}
                          className="p-3.5 rounded-2xl bg-white/10 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 border border-white/10 transition cursor-pointer"
                          title="Delete game"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Section Header & Filter Pills */}
              {games.length > 0 && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold text-white">
                      {section === "launchers"
                        ? "Game Launchers"
                        : "Your Synced Library"}
                    </h2>
                    <p className="text-xs text-slate-400">
                      {filteredGames.length} item(s) synced across your VORTEX
                      account
                    </p>
                  </div>

                  {section === "library" && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {(
                        [
                          { id: "ALL", label: "All" },
                          { id: "GAME", label: "Games" },
                          { id: "LAUNCHER", label: "Launchers" },
                          { id: "WEB_CLOUD", label: "Web / Cloud" },
                          { id: "FAVORITES", label: "Favorites" },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          onClick={() => setFilter(f.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                            filter === f.id
                              ? "bg-cyan-500/20 text-cyan-200 border border-cyan-500/40"
                              : "bg-white/5 text-slate-400 hover:text-white border border-transparent"
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Games Grid */}
              {loading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="h-64 rounded-2xl bg-white/5 animate-pulse"
                    />
                  ))}
                </div>
              ) : games.length === 0 ? (
                <div className="relative rounded-3xl overflow-hidden glass-panel border border-cyan-500/20 p-6 sm:p-10 space-y-8">
                  <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                    <div className="flex items-start gap-4 max-w-2xl">
                      <VortexLogo size={56} />
                      <div className="space-y-2">
                        <span className="inline-block text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                          Your Cloud Library Starts Here
                        </span>
                        <h3 className="text-2xl sm:text-3xl font-black text-white leading-tight">
                          Welcome to VORTEX, {user.displayName}
                        </h3>
                        <p className="text-sm text-slate-300 leading-relaxed">
                          This is your personal cross-device game &amp; launcher
                          hub. Nothing is pre-installed—once you add or install
                          your own games and launchers, they will appear right
                          here ready for one-click launch from any computer with
                          your profiles and cloud saves synced.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      {isMobile ? (
                        <div className="rounded-2xl bg-cyan-500/10 border border-cyan-500/30 px-4 py-3 text-xs text-cyan-100 flex items-center gap-2 max-w-xs">
                          <Smartphone className="w-4 h-4 text-cyan-400 shrink-0" />
                          <span>
                            Mobile Safe Mode: games are added &amp; played on
                            your PC/laptop. Use mobile to view your library and
                            update your games.
                          </span>
                        </div>
                      ) : (
                        <>
                          <button
                            onClick={() => setShowAddModal(true)}
                            className="px-5 py-3 rounded-2xl text-sm font-bold bg-gradient-to-r from-cyan-400 via-sky-400 to-blue-500 hover:brightness-110 text-slate-950 shadow-lg shadow-cyan-500/25 inline-flex items-center gap-2 transition cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                            Add New Game
                          </button>
                          <button
                            onClick={() => setSection("devices")}
                            className="px-4 py-3 rounded-2xl text-sm font-semibold bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 inline-flex items-center gap-2 transition cursor-pointer"
                          >
                            <Laptop className="w-4 h-4 text-cyan-400" />
                            Pair a PC
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-white/10">
                    <div className="rounded-2xl bg-slate-950/60 border border-white/10 p-5 space-y-2">
                      <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-300">
                        <Gamepad2 className="w-5 h-5" />
                      </div>
                      <h4 className="font-bold text-sm text-white">
                        1. Add Your Games &amp; Launchers
                      </h4>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Add any PC game, custom non-Steam app, browser/cloud
                        title, or store launcher. As soon as you add one, it
                        shows up in this library.
                      </p>
                    </div>

                    <div className="rounded-2xl bg-slate-950/60 border border-white/10 p-5 space-y-2">
                      <div className="w-9 h-9 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center text-violet-300">
                        <UserCheck className="w-5 h-5" />
                      </div>
                      <h4 className="font-bold text-sm text-white">
                        2. Attach Profiles &amp; Cloud Saves
                      </h4>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Link your gaming handles and save folders so your
                        account settings and local world saves stay backed up in
                        VORTEX Cloud.
                      </p>
                    </div>

                    <div className="rounded-2xl bg-slate-950/60 border border-white/10 p-5 space-y-2">
                      <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-300">
                        <Laptop className="w-5 h-5" />
                      </div>
                      <h4 className="font-bold text-sm text-white">
                        3. Play Across Devices
                      </h4>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Sign in to VORTEX on another device, pick a paired PC
                        (or launch directly), and hit Play—saves sync and your
                        game opens right away.
                      </p>
                    </div>
                  </div>
                </div>
              ) : filteredGames.length === 0 ? (
                <div className="glass-panel rounded-3xl p-12 text-center space-y-4">
                  <Gamepad2 className="w-12 h-12 text-slate-600 mx-auto" />
                  <div className="space-y-1">
                    <h3 className="text-lg font-bold text-white">
                      No matching games or launchers
                    </h3>
                    <p className="text-sm text-slate-400">
                      Try clearing your search/filter, or add a new game or
                      launcher to your library.
                    </p>
                  </div>
                  <button
                    onClick={() => setShowAddModal(true)}
                    className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-cyan-500 hover:bg-cyan-400 text-slate-950 inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Add New Game
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {filteredGames.map((game) => {
                    const pMeta =
                      PLATFORM_META[game.platform as GamePlatform] ||
                      PLATFORM_META.CUSTOM;
                    const saveCount =
                      game._count?.cloudSaves ?? game.cloudSaves?.length ?? 0;

                    return (
                      <div
                        key={game.id}
                        className="glass-card rounded-2xl overflow-hidden flex flex-col justify-between group"
                      >
                        {/* Card Visual Header */}
                        <div
                          className="relative h-36 p-4 flex flex-col justify-between overflow-hidden"
                          style={{
                            background: game.coverUrl
                              ? `linear-gradient(180deg, rgba(6,8,15,0.2) 0%, rgba(11,16,28,0.95) 100%), url(${game.coverUrl}) center/cover`
                              : `radial-gradient(circle at 80% 20%, ${game.accentColor}55, transparent 60%), linear-gradient(135deg, rgba(15,23,42,0.95) 0%, rgba(6,10,20,0.98) 100%)`,
                          }}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-slate-950/75 text-white border border-white/10 backdrop-blur-md">
                              {pMeta.label}
                            </span>
                            <button
                              onClick={() => handleToggleFavorite(game)}
                              className={`p-1.5 rounded-lg backdrop-blur-md transition cursor-pointer ${
                                game.isFavorite
                                  ? "bg-amber-400/20 text-amber-300"
                                  : "bg-slate-950/60 text-slate-400 hover:text-white"
                              }`}
                              title="Toggle favorite"
                            >
                              <Star
                                className={`w-4 h-4 ${
                                  game.isFavorite ? "fill-current" : ""
                                }`}
                              />
                            </button>
                          </div>

                          <div className="flex items-end justify-between gap-2">
                            <div>
                              <span className="text-[10px] uppercase tracking-wider text-slate-300/80 flex items-center gap-1">
                                {game.category === "LAUNCHER" ? (
                                  <Layers className="w-3 h-3" />
                                ) : game.category === "WEB_CLOUD" ? (
                                  <Globe className="w-3 h-3" />
                                ) : (
                                  <Gamepad2 className="w-3 h-3" />
                                )}
                                {game.category.replace("_", " / ")}
                              </span>
                              <h3 className="text-lg font-extrabold text-white leading-tight mt-0.5">
                                {game.title}
                              </h3>
                            </div>
                            <div
                              className="w-10 h-10 rounded-xl flex items-center justify-center font-black text-xs text-white border border-white/15 shrink-0"
                              style={{
                                background: `linear-gradient(135deg, ${game.accentColor}, #0f172a)`,
                              }}
                            >
                              {pMeta.short}
                            </div>
                          </div>
                        </div>

                        {/* Card Details & Actions */}
                        <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                          <div className="space-y-2.5">
                            <p className="text-xs text-slate-400 line-clamp-2 min-h-[2rem]">
                              {game.description ||
                                "Configured in your VORTEX cloud library."}
                            </p>

                            <div className="flex items-center gap-2 flex-wrap">
                              {game.linkedAccount ? (
                                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/25 inline-flex items-center gap-1">
                                  <UserCheck className="w-3 h-3" />
                                  {game.linkedAccount.handle}
                                </span>
                              ) : (
                                <button
                                  onClick={() => setSelectedGame(game)}
                                  className="text-[11px] px-2.5 py-0.5 rounded-full bg-white/5 text-slate-400 hover:text-cyan-300 border border-white/10 transition cursor-pointer"
                                >
                                  + Link account
                                </button>
                              )}

                              <span className="text-[11px] px-2 py-0.5 rounded-full bg-white/5 text-slate-300 inline-flex items-center gap-1">
                                <Cloud className="w-3 h-3 text-cyan-400" />
                                {saveCount} save{saveCount === 1 ? "" : "s"}
                              </span>

                              {game.updateStatus === "UPDATE_QUEUED" && (
                                <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-200 border border-amber-500/30 inline-flex items-center gap-1">
                                  <RefreshCw className="w-3 h-3" />
                                  Update queued
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 pt-2 border-t border-white/5">
                            {confirmDeleteId === game.id ? (
                              <>
                                <button
                                  disabled={deletingId === game.id}
                                  onClick={() => handleDeleteGame(game)}
                                  className="flex-1 py-2.5 rounded-xl font-bold text-xs bg-rose-500 hover:bg-rose-400 text-white transition cursor-pointer"
                                >
                                  {deletingId === game.id
                                    ? "Deleting..."
                                    : "Confirm Delete"}
                                </button>
                                <button
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-3 py-2.5 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/15 text-slate-200 transition cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <>
                                {isMobile ? (
                                  <button
                                    disabled={updatingId === game.id}
                                    onClick={() => handleUpdateGame(game)}
                                    className="flex-1 py-2.5 rounded-xl font-bold text-xs bg-gradient-to-r from-violet-500 to-cyan-500 hover:brightness-110 active:scale-[0.98] text-white flex items-center justify-center gap-1.5 shadow-md shadow-violet-500/20 transition cursor-pointer disabled:opacity-60"
                                  >
                                    <RefreshCw
                                      className={`w-3.5 h-3.5 ${
                                        updatingId === game.id
                                          ? "animate-spin"
                                          : ""
                                      }`}
                                    />
                                    {game.updateStatus === "UPDATE_QUEUED"
                                      ? "Update Queued"
                                      : "Update Game"}
                                  </button>
                                ) : (
                                  <>
                                    <button
                                      onClick={() =>
                                        handleLaunch(game, game.autoSyncSaves)
                                      }
                                      className="flex-1 py-2.5 rounded-xl font-bold text-xs bg-gradient-to-r from-cyan-500 to-blue-600 hover:brightness-110 active:scale-[0.98] text-white flex items-center justify-center gap-1.5 shadow-md shadow-cyan-500/20 transition cursor-pointer"
                                    >
                                      {game.category === "WEB_CLOUD" ? (
                                        <ExternalLink className="w-3.5 h-3.5" />
                                      ) : (
                                        <Play className="w-3.5 h-3.5 fill-current" />
                                      )}
                                      {targetDeviceId === "DIRECT"
                                        ? "Play"
                                        : "Launch on PC"}
                                    </button>
                                    <button
                                      disabled={updatingId === game.id}
                                      onClick={() => handleUpdateGame(game)}
                                      className={`px-3 py-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                                        game.updateStatus === "UPDATE_QUEUED"
                                          ? "bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border-amber-500/40"
                                          : "bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border-white/10"
                                      }`}
                                      title={
                                        game.updateStatus === "UPDATE_QUEUED"
                                          ? "Apply update queued from mobile"
                                          : "Check / update game"
                                      }
                                    >
                                      <RefreshCw
                                        className={`w-4 h-4 ${
                                          updatingId === game.id
                                            ? "animate-spin"
                                            : ""
                                        }`}
                                      />
                                    </button>
                                  </>
                                )}
                                <button
                                  onClick={() => setSelectedGame(game)}
                                  className="px-3 py-2.5 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/10 transition cursor-pointer"
                                  title="Configure launch & cloud saves"
                                >
                                  <Settings2 className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => setConfirmDeleteId(game.id)}
                                  className="px-3 py-2.5 rounded-xl text-xs font-semibold bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 border border-white/10 transition cursor-pointer"
                                  title="Delete game"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {section === "chats" && (
            <ChatsView
              user={user}
              initialPeerId={chatTargetPeerId}
              onUnreadChange={setUnreadChats}
            />
          )}

          {section === "friends" && (
            <FriendsView
              user={user}
              onUnreadChange={setUnreadChats}
              onOpenChat={(peerId) => {
                setChatTargetPeerId(peerId);
                setSection("chats");
              }}
            />
          )}

          {section === "saves" && (
            <CloudSavesView
              games={games}
              saves={saves}
              isMobile={isMobile}
              onRefresh={fetchAll}
            />
          )}

          {section === "accounts" && (
            <AccountsView accounts={accounts} onRefresh={fetchAll} />
          )}

          {section === "devices" && (
            <DevicesView devices={devices} onRefresh={fetchAll} />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 glass-panel border-t border-white/10 px-2 py-1.5 flex items-center justify-around">
        {(
          [
            { id: "library", label: "Library", icon: Gamepad2 },
            { id: "chats", label: "Chats", icon: MessageSquare, badge: unreadChats },
            {
              id: "friends",
              label: "Friends",
              icon: Users,
              badge: pendingFriendRequests,
            },
            { id: "saves", label: "Saves", icon: Cloud },
            { id: "devices", label: "Devices", icon: Laptop },
          ] as Array<{
            id: NavSection;
            label: string;
            icon: typeof Gamepad2;
            badge?: number;
          }>
        ).map((item) => {
          const active = section === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setSection(item.id)}
              className={`relative flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-xl text-[10px] font-semibold transition cursor-pointer ${
                active ? "text-cyan-300 bg-cyan-500/15" : "text-slate-400"
              }`}
            >
              <item.icon className="w-4 h-4" />
              <span>{item.label}</span>
              {item.badge && item.badge > 0 ? (
                <span className="absolute -top-0.5 right-1 px-1.5 py-0.2 rounded-full bg-cyan-400 text-slate-950 text-[9px] font-black">
                  {item.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      {showAddModal && !isMobile && (
        <AddGameModal
          existingGames={games}
          accounts={accounts}
          devices={devices}
          isLocalhost={isLocalhost}
          initialSourceDeviceId={
            targetDeviceId === "DIRECT" ? null : targetDeviceId
          }
          onClose={() => setShowAddModal(false)}
          onAddedMany={(newGames) => {
            setGames((prev) => [...newGames, ...prev]);
            showToast(
              newGames.length === 1
                ? `Added ${newGames[0].title}`
                : `Added ${newGames.length} programs`,
              "Synced to your VORTEX library across all devices.",
              "success"
            );
          }}
          onDevicesChanged={fetchAll}
        />
      )}

      {selectedGame && (
        <GameDetailModal
          game={selectedGame}
          accounts={accounts}
          devices={devices}
          selectedDeviceId={targetDeviceId === "DIRECT" ? null : targetDeviceId}
          isMobile={isMobile}
          onClose={() => setSelectedGame(null)}
          onUpdated={(updated) => {
            setGames((prev) =>
              prev.map((g) => (g.id === updated.id ? updated : g))
            );
            setSelectedGame(updated);
          }}
          onDeleted={(id) => {
            setGames((prev) => prev.filter((g) => g.id !== id));
            showToast("Removed from library", "Game deleted from VORTEX.", "info");
          }}
          onLaunch={(g, sync) => handleLaunch(g, sync)}
          onUpdate={(g) => handleUpdateGame(g)}
          onRefreshSaves={fetchAll}
        />
      )}

      {/* Live Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 max-w-sm rounded-2xl px-4 py-3.5 shadow-2xl border backdrop-blur-xl flex items-start gap-3 ${
            toast.tone === "error"
              ? "bg-rose-950/90 border-rose-500/40 text-rose-100"
              : toast.tone === "success"
                ? "bg-slate-900/95 border-cyan-400/40 text-white"
                : "bg-slate-900/95 border-white/15 text-white"
          }`}
        >
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold">{toast.title}</p>
            <p className="text-xs text-slate-300 mt-0.5 break-words">
              {toast.subtitle}
            </p>
          </div>
          <button
            onClick={() => setToast(null)}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
