"use client";

import { useState } from "react";
import { Cloud, Download, Loader2, Trash2, Upload } from "lucide-react";
import type { CloudSaveDTO, GameDTO } from "@/lib/types";

interface CloudSavesViewProps {
  games: GameDTO[];
  saves: CloudSaveDTO[];
  onRefresh: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function CloudSavesView({
  games,
  saves,
  onRefresh,
}: CloudSavesViewProps) {
  const [selectedGameId, setSelectedGameId] = useState(games[0]?.id || "");
  const [label, setLabel] = useState("");
  const [uploading, setUploading] = useState(false);
  const [filterGameId, setFilterGameId] = useState("ALL");
  const [msg, setMsg] = useState<string | null>(null);

  const visibleSaves =
    filterGameId === "ALL"
      ? saves
      : saves.filter((s) => s.gameId === filterGameId);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    const targetGameId = selectedGameId || games[0]?.id;
    if (!file || !targetGameId) return;

    setUploading(true);
    setMsg(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("gameId", targetGameId);
      if (label.trim()) form.append("label", label.trim());

      const res = await fetch("/api/saves", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) {
        setMsg(data.error || "Failed to upload save");
        return;
      }
      setLabel("");
      setMsg("Cloud save snapshot uploaded!");
      onRefresh();
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/saves/${id}`, { method: "DELETE" });
    if (res.ok) onRefresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white">Cloud Save Vault</h2>
        <p className="text-sm text-slate-400 mt-1">
          Back up and restore game saves (like Minecraft worlds, config files,
          and non-Steam save folders) across every device you log into.
        </p>
      </div>

      {/* Quick Upload Panel */}
      <div className="glass-panel rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-semibold text-white flex items-center gap-2">
          <Upload className="w-4 h-4 text-cyan-400" />
          Upload a Save Snapshot
        </h3>
        {games.length === 0 ? (
          <p className="text-xs text-slate-400">
            Add at least one game to your library first to upload cloud saves.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <select
              value={selectedGameId || games[0]?.id}
              onChange={(e) => setSelectedGameId(e.target.value)}
              className="md:col-span-4 rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2.5 text-sm text-white"
            >
              {games.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </select>
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Snapshot label (e.g. Before Ender Dragon)"
              className="md:col-span-5 rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2.5 text-sm text-white"
            />
            <label className="md:col-span-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:brightness-110 text-white text-sm font-semibold flex items-center justify-center gap-2 py-2.5 cursor-pointer">
              {uploading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              Choose File
              <input
                type="file"
                className="hidden"
                onChange={handleUpload}
                disabled={uploading}
              />
            </label>
          </div>
        )}
        {msg && <p className="text-xs text-cyan-300">{msg}</p>}
      </div>

      {/* Filter & List */}
      <div className="flex items-center justify-between gap-4">
        <p className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
          Stored Snapshots ({visibleSaves.length})
        </p>
        <select
          value={filterGameId}
          onChange={(e) => setFilterGameId(e.target.value)}
          className="rounded-xl bg-slate-950/80 border border-white/10 px-3 py-1.5 text-xs text-white"
        >
          <option value="ALL">All Games</option>
          {games.map((g) => (
            <option key={g.id} value={g.id}>
              {g.title}
            </option>
          ))}
        </select>
      </div>

      {visibleSaves.length === 0 ? (
        <div className="glass-panel rounded-2xl p-12 text-center space-y-2">
          <Cloud className="w-10 h-10 text-slate-600 mx-auto" />
          <p className="text-sm font-semibold text-slate-300">
            Your Cloud Save Vault is empty
          </p>
          <p className="text-xs text-slate-500">
            Upload a save archive above or pair a PC with the VORTEX Companion
            to sync automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleSaves.map((save) => (
            <div
              key={save.id}
              className="glass-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: `${save.game?.accentColor || "#06b6d4"}25`,
                    border: `1px solid ${save.game?.accentColor || "#06b6d4"}55`,
                  }}
                >
                  <Cloud className="w-5 h-5 text-cyan-300" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm text-white truncate">
                      {save.label}
                    </span>
                    {save.game && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-cyan-200">
                        {save.game.title}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400">
                    {save.fileName} • {formatBytes(save.sizeBytes)} •{" "}
                    {new Date(save.createdAt).toLocaleString()}
                    {save.device ? ` • From ${save.device.name}` : ""}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={`/api/saves/${save.id}/download`}
                  className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> Download
                </a>
                <button
                  onClick={() => handleDelete(save.id)}
                  className="p-2 rounded-xl text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                  title="Delete snapshot"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
