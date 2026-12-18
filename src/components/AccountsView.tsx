"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Loader2,
  Plus,
  Shield,
  Trash2,
  UserCheck,
} from "lucide-react";
import { PLATFORM_META, type GamePlatform } from "@/lib/catalog";
import type { LinkedAccountDTO } from "@/lib/types";

interface AccountsViewProps {
  accounts: LinkedAccountDTO[];
  onRefresh: () => void;
}

export function AccountsView({ accounts, onRefresh }: AccountsViewProps) {
  const [platform, setPlatform] = useState<GamePlatform>("ROBLOX");
  const [accountLabel, setAccountLabel] = useState("");
  const [handle, setHandle] = useState("");
  const [profileId, setProfileId] = useState("");
  const [launchFlagTemplate, setLaunchFlagTemplate] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platform,
          accountLabel:
            accountLabel.trim() ||
            `${PLATFORM_META[platform]?.label || platform} Main`,
          handle,
          profileId: profileId || null,
          launchFlagTemplate: launchFlagTemplate || null,
          notes: notes || null,
          sessionStatus: "SYNCED",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not link account");
        return;
      }
      setAccountLabel("");
      setHandle("");
      setProfileId("");
      setLaunchFlagTemplate("");
      setNotes("");
      onRefresh();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/accounts/${id}`, { method: "DELETE" });
    if (res.ok) onRefresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white">
          Linked Gaming Accounts & Profiles
        </h2>
        <p className="text-sm text-slate-400 mt-1">
          Connect your Roblox, Minecraft, Epic Games, Steam, Riot, and custom
          profiles to VORTEX so every title knows which account and launch flags
          to use across devices.
        </p>
      </div>

      {/* Security info banner */}
      <div className="rounded-xl bg-cyan-500/5 border border-cyan-500/20 p-4 flex items-start gap-3">
        <Shield className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
        <div className="text-xs text-slate-300 leading-relaxed">
          <strong className="text-cyan-300">Safe Session Architecture:</strong>{" "}
          VORTEX never asks for or stores your raw third-party passwords.
          Instead, it syncs your profile handles, launcher profile IDs, optional
          CLI flags (like <code className="text-cyan-200">--profile</code>), and
          local saves while letting each paired PC keep its native launcher
          logged in securely.
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Form */}
        <form
          onSubmit={handleAdd}
          className="lg:col-span-5 glass-panel rounded-2xl p-5 space-y-4 h-fit"
        >
          <h3 className="font-semibold text-white flex items-center gap-2 text-sm">
            <Plus className="w-4 h-4 text-cyan-400" />
            Link Platform Account
          </h3>

          <div>
            <label className="block text-xs text-slate-300 mb-1">
              Platform
            </label>
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value as GamePlatform)}
              className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2 text-sm text-white"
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
              Username / Gamertag / Handle *
            </label>
            <input
              required
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="e.g. @ArcBuilder, Steve123, RiotID#NA1"
              className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">
              Profile Label
            </label>
            <input
              value={accountLabel}
              onChange={(e) => setAccountLabel(e.target.value)}
              placeholder="e.g. Main Account, Alt, Competitive"
              className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2 text-sm text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">
                Profile / Account ID (optional)
              </label>
              <input
                value={profileId}
                onChange={(e) => setProfileId(e.target.value)}
                placeholder="SteamID64 / UUID"
                className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">
                Launch Flag Template (optional)
              </label>
              <input
                value={launchFlagTemplate}
                onChange={(e) => setLaunchFlagTemplate(e.target.value)}
                placeholder="--profile {{handle}}"
                className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3 py-2 text-xs text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">
              Notes (optional)
            </label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Signed in on Gaming PC & Laptop"
              className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-3.5 py-2 text-xs text-white"
            />
          </div>

          {error && (
            <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl p-2.5">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-xl text-sm font-semibold bg-gradient-to-r from-cyan-500 to-blue-600 hover:brightness-110 text-white flex items-center justify-center gap-2 cursor-pointer"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            Link Account to VORTEX
          </button>
        </form>

        {/* Accounts List */}
        <div className="lg:col-span-7 space-y-3">
          {accounts.length === 0 ? (
            <div className="glass-panel rounded-2xl p-10 text-center space-y-2">
              <UserCheck className="w-10 h-10 text-slate-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-300">
                No linked gaming accounts yet
              </p>
              <p className="text-xs text-slate-500">
                Add your Roblox, Minecraft, Epic Games, or Steam handles on the
                left to attach them to your library.
              </p>
            </div>
          ) : (
            accounts.map((acc) => {
              const meta =
                PLATFORM_META[acc.platform as GamePlatform] ||
                PLATFORM_META.CUSTOM;
              return (
                <div
                  key={acc.id}
                  className="glass-card rounded-2xl p-4 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className="w-12 h-12 rounded-xl flex items-center justify-center font-black text-xs text-white shrink-0"
                      style={{
                        background: `linear-gradient(135deg, ${meta.color}, #0f172a)`,
                      }}
                    >
                      {meta.short}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-bold text-white text-sm truncate">
                          {acc.handle}
                        </h4>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> {acc.sessionStatus}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400">
                        {acc.accountLabel} • {meta.label} •{" "}
                        {acc._count?.games || 0} linked game(s)
                      </p>
                      {acc.launchFlagTemplate && (
                        <code className="text-[10px] text-cyan-300/80 block mt-0.5">
                          Flags: {acc.launchFlagTemplate}
                        </code>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => handleDelete(acc.id)}
                    className="p-2 rounded-xl text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                    title="Unlink account"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
