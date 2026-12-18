"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Bookmark,
  Check,
  Loader2,
  MessageSquare,
  Search,
  Send,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { parseChatMessageLinks } from "@/lib/chat-links";
import type {
  ChatMessageDTO,
  ChatUserDTO,
  FriendDTO,
  FriendRequestDTO,
  UserDTO,
} from "@/lib/types";

interface ChatsViewProps {
  user: UserDTO;
  initialPeerId?: string | null;
  onUnreadChange?: (count: number) => void;
}

function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (sameDay) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function MessageText({ content }: { content: string }) {
  const segments = useMemo(() => parseChatMessageLinks(content), [content]);
  return (
    <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
      {segments.map((seg, i) =>
        seg.type === "link" ? (
          <a
            key={i}
            href={seg.href}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-cyan-300/70 underline-offset-2 text-cyan-200 hover:text-white font-medium break-all"
          >
            {seg.text}
          </a>
        ) : (
          <span key={i}>{seg.text}</span>
        )
      )}
    </p>
  );
}

export function ChatsView({
  user,
  initialPeerId,
  onUnreadChange,
}: ChatsViewProps) {
  const [friends, setFriends] = useState<FriendDTO[]>([]);
  const [requests, setRequests] = useState<FriendRequestDTO[]>([]);
  const [savedNotesLast, setSavedNotesLast] = useState<{
    id: string;
    content: string;
    senderId: string;
    createdAt: string;
  } | null>(null);
  const [loadingList, setLoadingList] = useState(true);

  // Active thread: user.id means "Saved Notes (PC <-> Phone)", otherwise a friend's user.id
  const [activePeerId, setActivePeerId] = useState<string>(
    initialPeerId || user.id
  );
  // On mobile (< md), toggle between thread list and active chat pane
  const [mobileShowThread, setMobileShowThread] = useState(
    Boolean(initialPeerId)
  );

  const [messages, setMessages] = useState<ChatMessageDTO[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [search, setSearch] = useState("");

  // Add friend form state
  const [showAddFriend, setShowAddFriend] = useState(false);
  const [friendUsername, setFriendUsername] = useState("");
  const [addingFriend, setAddingFriend] = useState(false);
  const [friendStatus, setFriendStatus] = useState<{
    text: string;
    tone: "ok" | "err";
  } | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const prevMsgCountRef = useRef(0);

  const loadFriends = useCallback(async () => {
    try {
      const res = await fetch("/api/friends");
      if (!res.ok) return;
      const data = await res.json();
      setFriends(data.friends || []);
      setRequests(data.requests || []);
      setSavedNotesLast(data.savedNotesLast || null);
      if (typeof data.totalUnread === "number") {
        onUnreadChange?.(data.totalUnread);
      }
    } finally {
      setLoadingList(false);
    }
  }, [onUnreadChange]);

  const loadMessages = useCallback(
    async (peerId: string, silent = false) => {
      if (!silent) setLoadingMessages(true);
      try {
        const res = await fetch(
          `/api/chats/messages?peerId=${encodeURIComponent(peerId)}`
        );
        if (!res.ok) return;
        const data = await res.json();
        setMessages(data.messages || []);
      } finally {
        if (!silent) setLoadingMessages(false);
      }
    },
    []
  );

  useEffect(() => {
    if (initialPeerId) {
      setActivePeerId(initialPeerId);
      setMobileShowThread(true);
    }
  }, [initialPeerId]);

  useEffect(() => {
    loadFriends();
  }, [loadFriends]);

  useEffect(() => {
    prevMsgCountRef.current = 0;
    loadMessages(activePeerId, false);
  }, [activePeerId, loadMessages]);

  // Live polling every 2.5s for real-time PC <-> Mobile & Friend messaging
  useEffect(() => {
    const interval = setInterval(() => {
      loadMessages(activePeerId, true);
      loadFriends();
    }, 2500);
    return () => clearInterval(interval);
  }, [activePeerId, loadMessages, loadFriends]);

  useEffect(() => {
    if (messages.length > prevMsgCountRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
    prevMsgCountRef.current = messages.length;
  }, [messages.length]);

  const activeFriend = useMemo(
    () => friends.find((f) => f.user.id === activePeerId) || null,
    [friends, activePeerId]
  );

  const isSavedNotes = activePeerId === user.id;

  const activePeerInfo: ChatUserDTO | null = isSavedNotes
    ? {
        id: user.id,
        username: user.username,
        displayName: "Saved Notes (PC ↔ Phone)",
        avatarColor: user.avatarColor,
      }
    : activeFriend?.user || null;

  const filteredFriends = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return friends;
    return friends.filter(
      (f) =>
        f.user.displayName.toLowerCase().includes(q) ||
        f.user.username.toLowerCase().includes(q)
    );
  }, [friends, search]);

  const incomingRequests = useMemo(
    () => requests.filter((r) => r.direction === "INCOMING"),
    [requests]
  );
  const outgoingRequests = useMemo(
    () => requests.filter((r) => r.direction === "OUTGOING"),
    [requests]
  );

  async function handleSend(e?: React.FormEvent) {
    e?.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending) return;

    setSending(true);
    try {
      const res = await fetch("/api/chats/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipientId: activePeerId,
          content: trimmed,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setDraft("");
        if (data.message) {
          setMessages((prev) => [...prev, data.message]);
        }
        loadFriends();
      }
    } finally {
      setSending(false);
    }
  }

  async function handleDeleteMessage(msgId: string) {
    setMessages((prev) => prev.filter((m) => m.id !== msgId));
    await fetch(`/api/chats/messages/${msgId}`, { method: "DELETE" });
    loadFriends();
  }

  async function handleAddFriend(e: React.FormEvent) {
    e.preventDefault();
    if (!friendUsername.trim()) return;
    setAddingFriend(true);
    setFriendStatus(null);
    try {
      const res = await fetch("/api/friends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: friendUsername.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFriendStatus({
          text: data.error || "Could not add friend",
          tone: "err",
        });
        return;
      }
      setFriendUsername("");
      setFriendStatus({
        text: data.message || "Friend request sent!",
        tone: "ok",
      });
      loadFriends();
    } finally {
      setAddingFriend(false);
    }
  }

  async function handleAcceptRequest(id: string) {
    const res = await fetch(`/api/friends/${id}`, { method: "PATCH" });
    if (res.ok) loadFriends();
  }

  async function handleRemoveFriendship(id: string, switchBack = false) {
    const res = await fetch(`/api/friends/${id}`, { method: "DELETE" });
    if (res.ok) {
      if (switchBack) {
        setActivePeerId(user.id);
        setMobileShowThread(false);
      }
      loadFriends();
    }
  }

  function openThread(peerId: string) {
    setActivePeerId(peerId);
    setMobileShowThread(true);
  }

  return (
    <div className="glass-panel rounded-3xl overflow-hidden border border-white/10 h-[calc(100vh-148px)] md:h-[calc(100vh-132px)] min-h-[500px] flex">
      {/* LEFT PANE: Conversations & Friends */}
      <div
        className={`w-full md:w-80 lg:w-96 shrink-0 border-r border-white/10 flex flex-col bg-slate-950/50 ${
          mobileShowThread ? "hidden md:flex" : "flex"
        }`}
      >
        {/* Pane Header */}
        <div className="p-4 border-b border-white/10 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-cyan-400" />
                Chats
              </h2>
              <p className="text-[11px] text-slate-400">
                Your handle:{" "}
                <span className="text-cyan-300 font-semibold">
                  @{user.username}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowAddFriend((s) => !s);
                setFriendStatus(null);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                showAddFriend
                  ? "bg-cyan-500/20 text-cyan-200 border border-cyan-500/40"
                  : "bg-gradient-to-r from-cyan-500 to-blue-600 text-white hover:brightness-110"
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              Add Friend
            </button>
          </div>

          {showAddFriend && (
            <form
              onSubmit={handleAddFriend}
              className="rounded-2xl bg-slate-900/90 border border-cyan-500/30 p-3 space-y-2"
            >
              <label className="block text-[11px] font-medium text-slate-300">
                Add a VORTEX friend by username
              </label>
              <div className="flex gap-2">
                <input
                  value={friendUsername}
                  onChange={(e) => setFriendUsername(e.target.value)}
                  placeholder="@username"
                  className="flex-1 rounded-xl bg-slate-950 border border-white/10 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="submit"
                  disabled={addingFriend}
                  className="px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  {addingFriend ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    "Send"
                  )}
                </button>
              </div>
              {friendStatus && (
                <p
                  className={`text-[11px] ${
                    friendStatus.tone === "ok"
                      ? "text-emerald-300"
                      : "text-rose-300"
                  }`}
                >
                  {friendStatus.text}
                </p>
              )}
            </form>
          )}

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search friends..."
              className="w-full rounded-xl bg-slate-950/80 border border-white/10 pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />
          </div>
        </div>

        {/* Scrollable Threads List */}
        <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
          {/* Pending Friend Requests */}
          {incomingRequests.length > 0 && (
            <div className="space-y-1.5">
              <p className="px-2 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                Friend Requests ({incomingRequests.length})
              </p>
              {incomingRequests.map((req) => (
                <div
                  key={req.id}
                  className="rounded-2xl bg-amber-500/10 border border-amber-500/25 p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold text-slate-950 shrink-0"
                      style={{ backgroundColor: req.user.avatarColor }}
                    >
                      {req.user.displayName.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">
                        {req.user.displayName}
                      </p>
                      <p className="text-[10px] text-slate-400 truncate">
                        @{req.user.username}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => handleAcceptRequest(req.id)}
                      className="p-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 cursor-pointer"
                      title="Accept"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleRemoveFriendship(req.id)}
                      className="p-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 cursor-pointer"
                      title="Decline"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Pinned Saved Notes (PC <-> Phone) */}
          <div className="space-y-1">
            <p className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Your Devices
            </p>
            <button
              type="button"
              onClick={() => openThread(user.id)}
              className={`w-full text-left rounded-2xl p-3 flex items-center gap-3 transition cursor-pointer ${
                isSavedNotes
                  ? "bg-cyan-500/15 border border-cyan-500/35"
                  : "hover:bg-white/5 border border-transparent"
              }`}
            >
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-cyan-400 to-violet-500 flex items-center justify-center text-slate-950 shrink-0">
                <Bookmark className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-white truncate">
                    Saved Notes
                  </p>
                  <span className="text-[10px] text-cyan-300 shrink-0">
                    PC ↔ Phone
                  </span>
                </div>
                <p className="text-xs text-slate-400 truncate mt-0.5">
                  {savedNotesLast
                    ? savedNotesLast.content
                    : "Send links, lobby codes & notes between devices"}
                </p>
              </div>
            </button>
          </div>

          {/* Friends List */}
          <div className="space-y-1">
            <p className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Users className="w-3 h-3" />
              Direct Messages ({filteredFriends.length})
            </p>

            {loadingList ? (
              <div className="py-6 flex justify-center">
                <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
              </div>
            ) : filteredFriends.length === 0 ? (
              <div className="rounded-2xl bg-slate-900/50 border border-white/5 p-4 text-center space-y-1.5">
                <p className="text-xs font-semibold text-slate-300">
                  No friends added yet
                </p>
                <p className="text-[11px] text-slate-500">
                  Tap <strong>Add Friend</strong> above to connect with friends
                  by @username, or use <strong>Saved Notes</strong> right now!
                </p>
              </div>
            ) : (
              filteredFriends.map((f) => {
                const active = activePeerId === f.user.id;
                return (
                  <button
                    key={f.friendshipId}
                    type="button"
                    onClick={() => openThread(f.user.id)}
                    className={`w-full text-left rounded-2xl p-3 flex items-center gap-3 transition cursor-pointer ${
                      active
                        ? "bg-cyan-500/15 border border-cyan-500/35"
                        : "hover:bg-white/5 border border-transparent"
                    }`}
                  >
                    <div
                      className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs text-slate-950 shrink-0"
                      style={{ backgroundColor: f.user.avatarColor }}
                    >
                      {f.user.displayName.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold text-white truncate">
                          {f.user.displayName}
                        </p>
                        {f.unreadCount > 0 ? (
                          <span className="px-1.5 py-0.5 rounded-full bg-cyan-400 text-slate-950 text-[10px] font-black shrink-0">
                            {f.unreadCount}
                          </span>
                        ) : f.lastMessage ? (
                          <span className="text-[10px] text-slate-500 shrink-0">
                            {formatMessageTime(f.lastMessage.createdAt)}
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs text-slate-400 truncate mt-0.5">
                        {f.lastMessage
                          ? `${
                              f.lastMessage.senderId === user.id ? "You: " : ""
                            }${f.lastMessage.content}`
                          : `@${f.user.username} • Say hi!`}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {outgoingRequests.length > 0 && (
            <div className="space-y-1 pt-2">
              <p className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Sent Requests ({outgoingRequests.length})
              </p>
              {outgoingRequests.map((req) => (
                <div
                  key={req.id}
                  className="rounded-xl bg-white/5 px-3 py-2 flex items-center justify-between text-xs text-slate-400"
                >
                  <span className="truncate">@{req.user.username}</span>
                  <button
                    onClick={() => handleRemoveFriendship(req.id)}
                    className="text-[10px] text-slate-500 hover:text-rose-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* RIGHT PANE: Active Conversation */}
      <div
        className={`flex-1 flex flex-col min-w-0 bg-slate-950/25 ${
          mobileShowThread ? "flex" : "hidden md:flex"
        }`}
      >
        {/* Chat Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 bg-slate-950/60 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileShowThread(false)}
              className="md:hidden p-1.5 -ml-1 rounded-xl text-slate-300 hover:bg-white/10 cursor-pointer"
              title="Back to chats"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            {isSavedNotes ? (
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-cyan-400 to-violet-500 flex items-center justify-center text-slate-950 shrink-0">
                <Bookmark className="w-4 h-4" />
              </div>
            ) : (
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs text-slate-950 shrink-0"
                style={{
                  backgroundColor: activePeerInfo?.avatarColor || "#06b6d4",
                }}
              >
                {(activePeerInfo?.displayName || "??")
                  .slice(0, 2)
                  .toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white truncate">
                {activePeerInfo?.displayName || "Chat"}
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                {isSavedNotes
                  ? "Synced privately across your PC, laptop, and phone"
                  : `@${activePeerInfo?.username} • Links open safely in new tab`}
              </p>
            </div>
          </div>

          {activeFriend && (
            <button
              type="button"
              onClick={() =>
                handleRemoveFriendship(activeFriend.friendshipId, true)
              }
              className="p-2 rounded-xl text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 transition cursor-pointer"
              title="Remove friend"
            >
              <UserMinus className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Messages Stream */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {loadingMessages ? (
            <div className="h-full flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
            </div>
          ) : messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6 space-y-2">
              <MessageSquare className="w-10 h-10 text-slate-600" />
              <p className="text-sm font-semibold text-slate-200">
                {isSavedNotes
                  ? "Your PC ↔ Phone Space"
                  : `Start chatting with ${activePeerInfo?.displayName}`}
              </p>
              <p className="text-xs text-slate-400 max-w-sm">
                {isSavedNotes
                  ? "Drop game room codes (like Among Us codes), links, or notes here—they sync instantly between your computer and your phone."
                  : "Send a message, game invite, or link below. Everything stays synced across PC and mobile."}
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const mine = msg.senderId === user.id;
              return (
                <div
                  key={msg.id}
                  className={`flex ${mine ? "justify-end" : "justify-start"} group`}
                >
                  <div
                    className={`max-w-[85%] sm:max-w-[72%] rounded-2xl px-4 py-2.5 space-y-1 relative ${
                      mine
                        ? "bg-gradient-to-br from-cyan-500/25 via-sky-500/20 to-blue-600/25 border border-cyan-400/30 text-white rounded-br-sm"
                        : "bg-slate-900/90 border border-white/10 text-slate-100 rounded-bl-sm"
                    }`}
                  >
                    <MessageText content={msg.content} />
                    <div className="flex items-center justify-end gap-2 pt-0.5">
                      <span className="text-[10px] text-slate-400">
                        {formatMessageTime(msg.createdAt)}
                      </span>
                      {mine && (
                        <button
                          type="button"
                          onClick={() => handleDeleteMessage(msg.id)}
                          className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-rose-300 transition cursor-pointer"
                          title="Delete message"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Message Composer */}
        <form
          onSubmit={handleSend}
          className="p-3 sm:p-4 border-t border-white/10 bg-slate-950/70 flex items-end gap-2.5"
        >
          <textarea
            rows={1}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            maxLength={2000}
            placeholder={
              isSavedNotes
                ? "Message yourself (links, game codes, notes)..."
                : `Message ${activePeerInfo?.displayName || "friend"}...`
            }
            className="flex-1 resize-none rounded-2xl bg-slate-900/90 border border-white/10 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 max-h-32"
          />
          <button
            type="submit"
            disabled={!draft.trim() || sending}
            className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-cyan-400 to-blue-500 hover:brightness-110 text-slate-950 font-bold text-sm flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
          >
            {sending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </div>
    </div>
  );
}
