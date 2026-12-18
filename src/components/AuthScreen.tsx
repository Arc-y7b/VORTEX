"use client";

import { useState } from "react";
import {
  Cloud,
  Gamepad2,
  Laptop,
  Loader2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { VortexLogo } from "./VortexLogo";
import type { UserDTO } from "@/lib/types";

interface AuthScreenProps {
  onAuthenticated: (user: UserDTO) => void;
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<"login" | "register">("register");
  const [identifier, setIdentifier] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [seedStarterLibrary, setSeedStarterLibrary] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const endpoint =
        mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login"
          ? { identifier, password }
          : {
              username,
              email,
              displayName: displayName || username,
              password,
              seedStarterLibrary,
            };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Authentication failed");
        return;
      }

      onAuthenticated(data.user);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left Value Prop Hero */}
        <div className="lg:col-span-6 space-y-6">
          <div className="inline-flex items-center gap-3">
            <VortexLogo size={46} />
            <div>
              <h1 className="text-3xl font-black tracking-wider bg-gradient-to-r from-cyan-300 via-sky-300 to-violet-400 bg-clip-text text-transparent">
                VORTEX
              </h1>
              <p className="text-xs uppercase tracking-[0.25em] text-slate-400">
                Universal Game Hub
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-3xl sm:text-4xl font-bold leading-tight text-white">
              Your entire game library, synced to{" "}
              <span className="text-cyan-400">every device</span>.
            </h2>
            <p className="text-slate-400 text-base leading-relaxed">
              Add Roblox, Minecraft, Epic Games Launcher, Steam, and any custom
              non-Steam game to your VORTEX account. Switch PCs, open VORTEX,
              and click Play with your profiles and cloud saves ready to go.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <div className="glass-panel rounded-xl p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-cyan-400 font-semibold text-sm">
                <Gamepad2 className="w-4 h-4" />
                Games & Launchers
              </div>
              <p className="text-xs text-slate-400">
                Launch Roblox, Minecraft, Epic Games, Steam, Riot, or custom
                executables from one clean library.
              </p>
            </div>
            <div className="glass-panel rounded-xl p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-violet-400 font-semibold text-sm">
                <Cloud className="w-4 h-4" />
                Cloud Save Vault
              </div>
              <p className="text-xs text-slate-400">
                Automatically syncs local save folders (like Minecraft worlds)
                across every paired PC.
              </p>
            </div>
            <div className="glass-panel rounded-xl p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-emerald-400 font-semibold text-sm">
                <Laptop className="w-4 h-4" />
                Desktop Companion
              </div>
              <p className="text-xs text-slate-400">
                Pair your home PC or laptop to trigger one-click remote &
                protocol launches seamlessly.
              </p>
            </div>
            <div className="glass-panel rounded-xl p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-sky-400 font-semibold text-sm">
                <ShieldCheck className="w-4 h-4" />
                Linked Profiles
              </div>
              <p className="text-xs text-slate-400">
                Keep your platform handles, profile flags, and launch presets
                attached to every title safely.
              </p>
            </div>
          </div>
        </div>

        {/* Right Auth Card */}
        <div className="lg:col-span-6">
          <div className="glass-panel rounded-2xl p-6 sm:p-8 shadow-2xl shadow-cyan-950/30">
            <div className="flex rounded-xl bg-slate-950/70 p-1 mb-6 border border-white/5">
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setError(null);
                }}
                className={`flex-1 py-2.5 text-sm font-semibold rounded-lg transition cursor-pointer ${
                  mode === "register"
                    ? "bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-lg shadow-cyan-500/20"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Create Account
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                }}
                className={`flex-1 py-2.5 text-sm font-semibold rounded-lg transition cursor-pointer ${
                  mode === "login"
                    ? "bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-lg shadow-cyan-500/20"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Sign In
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === "login" ? (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Username or Email
                  </label>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="player1 or you@example.com"
                    className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        Username
                      </label>
                      <input
                        type="text"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="arc_gamer"
                        className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        Display Name
                      </label>
                      <input
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Arc"
                        className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full rounded-xl bg-slate-950/80 border border-white/10 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                />
              </div>

              {mode === "register" && (
                <label className="flex items-start gap-2.5 rounded-xl bg-cyan-500/5 border border-cyan-500/20 p-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={seedStarterLibrary}
                    onChange={(e) => setSeedStarterLibrary(e.target.checked)}
                    className="mt-0.5 rounded border-slate-600 accent-cyan-400"
                  />
                  <span className="text-xs text-slate-300 leading-relaxed">
                    <span className="font-semibold text-cyan-300 inline-flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" /> Pre-load starter pack
                    </span>
                    <br />
                    Automatically add <strong>Roblox</strong>,{" "}
                    <strong>Minecraft</strong>, and{" "}
                    <strong>Epic Games Launcher</strong> to your library.
                  </span>
                </label>
              )}

              {error && (
                <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-2.5 text-xs text-rose-300">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl font-semibold text-sm bg-gradient-to-r from-cyan-500 via-sky-500 to-violet-600 hover:brightness-110 active:scale-[0.99] transition text-white shadow-lg shadow-cyan-500/25 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                {mode === "login"
                  ? "Enter VORTEX Hub"
                  : "Create VORTEX Account"}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
