"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Check,
  Clock,
  Copy,
  Loader2,
  MessageSquare,
  Search,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import type { FriendDTO, FriendRequestDTO, UserDTO } from "@/lib/types";

interface SearchResultUser {
  id: string;
  username: string;
  displayName: string;
  avatarColor: string;
  friendshipId: string | null;
  relation: "NONE" | "FRIENDS" | "PENDING_SENT" | "PENDING_RECEIVED";
}

interface FriendsViewProps {
  user: UserDTO;
  onOpenChat: (peerId: string) => void;
  onUnreadChange?: (count: number) => void;
}

export function FriendsView({
  user,
  onOpenChat,
  onUnreadChange,
}: FriendsViewProps) {
  const [friends, setFriends] = useState<FriendDTO[]>([]);
  const [requests, setRequests] = useState<FriendRequestDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const [usernameInput, setUsernameInput] = useState("");
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{
    text: string;
    tone: "ok" | "err";
  } | null>(null);
  const [copiedHandle, setCopiedHandle] = useState(false);

  const [searchResults, setSearchResults] = useState<SearchResultUser[]>([]);
  const [searching, setSearching] = useState(false);

  const loadFriends = useCallback(async () => {
    try {
      const res = await fetch("/api/friends");
      if (!res.ok) return;
      const data = await res.json();
      setFriends(data.friends || []);
      setRequests(data.requests || []);
      if (typeof data.totalUnread === "number") {
        onUnreadChange?.(data.totalUnread);
      }
    } finally {
      setLoading(false);
    }
  }, [onUnreadChange]);

  const searchUsers = useCallback(async (q: string) => {
    setSearching(true);
    try {
      const res = await fetch(
        `/api/friends/search?q=${encodeURIComponent(q.trim())}`
      );
      if (res.ok) {
        const data = await res.json();
        setSearchResults(data.users || []);
      }
    } finally {
      setSearching(false);
    }
  }, []);

  useEffect(() => {
    loadFriends();
    searchUsers("");
  }, [loadFriends, searchUsers]);

  useEffect(() => {
    const t = setTimeout(() => {
      searchUsers(usernameInput);
    }, 200);
    return () => clearTimeout(t);
  }, [usernameInput, searchUsers]);

  async function sendFriendRequest(targetUsername: string) {
    if (!targetUsername.trim()) return;
    setSending(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/friends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: targetUsername.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          text: data.error || "Could not send friend request",
          tone: "err",
        });
        return;
      }
      setFeedback({
        text: data.message || "Friend request sent!",
        tone: "ok",
      });
      setUsernameInput("");
      await Promise.all([loadFriends(), searchUsers("")]);
    } finally {
      setSending(false);
    }
  }

  async function handleAccept(friendshipId: string) {
    const res = await fetch(`/api/friends/${friendshipId}`, {
      method: "PATCH",
    });
    if (res.ok) {
      await Promise.all([loadFriends(), searchUsers(usernameInput)]);
    }
  }

  async function handleRemove(friendshipId: string) {
    const res = await fetch(`/api/friends/${friendshipId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await Promise.all([loadFriends(), searchUsers(usernameInput)]);
    }
  }

  function copyMyHandle() {
    navigator.clipboard.writeText(`@${user.username}`);
    setCopiedHandle(true);
    setTimeout(() => setCopiedHandle(false), 2000);
  }

  const incoming = requests.filter((r) => r.direction === "INCOMING");
  const outgoing = requests.filter((r) => r.direction === "OUTGOING");

  return (
    <div className="space-y-6">
      {/* Header + Your VORTEX Tag */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-2.5">
            <Users className="w-6 h-6 text-cyan-400" />
            Friends &amp; Add Friends
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Add your friends by their VORTEX username so you can message each
            other across PC and mobile.
          </p>
        </div>

        <div className="glass-panel rounded-2xl px-4 py-2.5 flex items-center gap-3 w-fit">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-slate-400">
              Your VORTEX Username
            </p>
            <p className="text-sm font-bold text-cyan-300">@{user.username}</p>
          </div>
          <button
            type="button"
            onClick={copyMyHandle}
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white flex items-center gap-1.5 transition cursor-pointer"
          >
            {copiedHandle ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" /> Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" /> Copy
              </>
            )}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT: Add Friend & Discover Players */}
        <div className="lg:col-span-5 space-y-4">
          <div className="glass-panel rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-cyan-400" />
              Add a Friend
            </h3>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendFriendRequest(usernameInput);
              }}
              className="flex gap-2"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="Enter @username or search..."
                  className="w-full rounded-xl bg-slate-950/90 border border-white/10 pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                />
              </div>
              <button
                type="submit"
                disabled={!usernameInput.trim() || sending}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 hover:brightness-110 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40"
              >
                {sending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <UserPlus className="w-4 h-4" />
                )}
                Add
              </button>
            </form>

            {feedback && (
              <div
                className={`rounded-xl px-3.5 py-2 text-xs border ${
                  feedback.tone === "ok"
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-200"
                    : "bg-rose-500/10 border-rose-500/30 text-rose-200"
                }`}
              >
                {feedback.text}
              </div>
            )}

            {/* Player Directory / Search Results */}
            <div className="pt-2 border-t border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {usernameInput.trim()
                    ? "Matching VORTEX Players"
                    : "Players on This VORTEX Server"}
                </p>
                {searching && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />
                )}
              </div>

              {searchResults.length === 0 ? (
                <p className="text-xs text-slate-500 py-3 text-center">
                  {usernameInput.trim()
                    ? `No players matching "${usernameInput.trim()}".`
                    : "No other VORTEX accounts registered yet—tell a friend to sign up and share their @username!"}
                </p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {searchResults.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-xl bg-slate-950/70 border border-white/10 px-3 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs text-slate-950 shrink-0"
                          style={{ backgroundColor: p.avatarColor }}
                        >
                          {p.displayName.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white truncate">
                            {p.displayName}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate">
                            @{p.username}
                          </p>
                        </div>
                      </div>

                      {p.relation === "FRIENDS" ? (
                        <button
                          onClick={() => onOpenChat(p.id)}
                          className="px-3 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-500/30 text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          Chat
                        </button>
                      ) : p.relation === "PENDING_SENT" ? (
                        <span className="px-2.5 py-1.5 rounded-xl bg-white/5 text-slate-400 text-[11px] font-medium flex items-center gap-1 shrink-0">
                          <Clock className="w-3 h-3" /> Sent
                        </span>
                      ) : p.relation === "PENDING_RECEIVED" &&
                        p.friendshipId ? (
                        <button
                          onClick={() => handleAccept(p.friendshipId!)}
                          className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold shrink-0 cursor-pointer"
                        >
                          Accept
                        </button>
                      ) : (
                        <button
                          onClick={() => sendFriendRequest(p.username)}
                          className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-cyan-500 hover:text-slate-950 text-white text-xs font-semibold flex items-center gap-1 shrink-0 transition cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5" /> Add
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT: Friend Requests + Friends List */}
        <div className="lg:col-span-7 space-y-5">
          {/* Incoming Requests */}
          {incoming.length > 0 && (
            <div className="glass-panel rounded-2xl p-5 space-y-3 border border-amber-500/30">
              <h3 className="text-sm font-bold text-amber-200">
                Incoming Friend Requests ({incoming.length})
              </h3>
              <div className="space-y-2">
                {incoming.map((req) => (
                  <div
                    key={req.id}
                    className="rounded-xl bg-amber-500/10 border border-amber-500/20 px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs text-slate-950 shrink-0"
                        style={{ backgroundColor: req.user.avatarColor }}
                      >
                        {req.user.displayName.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">
                          {req.user.displayName}
                        </p>
                        <p className="text-xs text-slate-400 truncate">
                          @{req.user.username} wants to be friends
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => handleAccept(req.id)}
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" /> Accept
                      </button>
                      <button
                        onClick={() => handleRemove(req.id)}
                        className="p-2 rounded-xl bg-white/10 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 cursor-pointer"
                        title="Decline"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Accepted Friends */}
          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-emerald-400" />
                Your Friends ({friends.length})
              </h3>
            </div>

            {loading ? (
              <div className="py-10 flex justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
              </div>
            ) : friends.length === 0 ? (
              <div className="rounded-2xl bg-slate-950/60 border border-white/5 p-8 text-center space-y-2">
                <Users className="w-9 h-9 text-slate-600 mx-auto" />
                <p className="text-sm font-semibold text-slate-300">
                  No friends yet
                </p>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Search for a friend&apos;s username on the left and send a
                  request. Once accepted, you can message each other anytime!
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {friends.map((f) => (
                  <div
                    key={f.friendshipId}
                    className="rounded-2xl bg-slate-950/70 border border-white/10 p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs text-slate-950 shrink-0"
                          style={{ backgroundColor: f.user.avatarColor }}
                        >
                          {f.user.displayName.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white truncate">
                            {f.user.displayName}
                          </p>
                          <p className="text-xs text-slate-400 truncate">
                            @{f.user.username}
                          </p>
                        </div>
                      </div>
                      {f.unreadCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-cyan-400 text-slate-950 text-[10px] font-black shrink-0">
                          {f.unreadCount} new
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        onClick={() => onOpenChat(f.user.id)}
                        className="flex-1 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:brightness-110 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Message
                      </button>
                      <button
                        onClick={() => handleRemove(f.friendshipId)}
                        className="p-2 rounded-xl bg-white/5 hover:bg-rose-500/15 text-slate-400 hover:text-rose-300 border border-white/10 transition cursor-pointer"
                        title="Remove friend"
                      >
                        <UserMinus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Outgoing Requests */}
          {outgoing.length > 0 && (
            <div className="glass-panel rounded-2xl p-4 space-y-2">
              <p className="text-xs font-semibold text-slate-400">
                Pending Sent Requests ({outgoing.length})
              </p>
              <div className="space-y-1.5">
                {outgoing.map((req) => (
                  <div
                    key={req.id}
                    className="rounded-xl bg-slate-950/60 border border-white/5 px-3.5 py-2 flex items-center justify-between text-xs"
                  >
                    <span className="text-slate-200">
                      {req.user.displayName}{" "}
                      <span className="text-slate-500">
                        (@{req.user.username})
                      </span>
                    </span>
                    <button
                      onClick={() => handleRemove(req.id)}
                      className="text-slate-400 hover:text-rose-300 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
