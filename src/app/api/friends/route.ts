import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const addFriendSchema = z.object({
  username: z.string().trim().min(1, "Enter a username"),
});

const USER_SELECT = {
  id: true,
  username: true,
  displayName: true,
  avatarColor: true,
};

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const friendships = await prisma.friendship.findMany({
    where: {
      OR: [{ requesterId: user.id }, { addresseeId: user.id }],
    },
    include: {
      requester: { select: USER_SELECT },
      addressee: { select: USER_SELECT },
    },
    orderBy: { updatedAt: "desc" },
  });

  const accepted = friendships.filter((f) => f.status === "ACCEPTED");
  const pending = friendships.filter((f) => f.status === "PENDING");

  const friends = await Promise.all(
    accepted.map(async (f) => {
      const peer = f.requesterId === user.id ? f.addressee : f.requester;
      const [lastMessage, unreadCount] = await Promise.all([
        prisma.chatMessage.findFirst({
          where: {
            OR: [
              { senderId: user.id, recipientId: peer.id },
              { senderId: peer.id, recipientId: user.id },
            ],
          },
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            content: true,
            senderId: true,
            createdAt: true,
          },
        }),
        prisma.chatMessage.count({
          where: {
            senderId: peer.id,
            recipientId: user.id,
            readAt: null,
          },
        }),
      ]);

      return {
        friendshipId: f.id,
        user: peer,
        lastMessage,
        unreadCount,
      };
    })
  );

  // Sort friends by most recent message first
  friends.sort((a, b) => {
    const aTime = a.lastMessage ? new Date(a.lastMessage.createdAt).getTime() : 0;
    const bTime = b.lastMessage ? new Date(b.lastMessage.createdAt).getTime() : 0;
    return bTime - aTime;
  });

  const requests = pending.map((f) => ({
    id: f.id,
    direction: f.addresseeId === user.id ? "INCOMING" : "OUTGOING",
    user: f.requesterId === user.id ? f.addressee : f.requester,
    createdAt: f.createdAt,
  }));

  const savedNotesLast = await prisma.chatMessage.findFirst({
    where: { senderId: user.id, recipientId: user.id },
    orderBy: { createdAt: "desc" },
    select: { id: true, content: true, senderId: true, createdAt: true },
  });

  const incomingRequestsCount = requests.filter(
    (r) => r.direction === "INCOMING"
  ).length;
  const totalUnread =
    friends.reduce((sum, f) => sum + f.unreadCount, 0) + incomingRequestsCount;

  return NextResponse.json({
    friends,
    requests,
    savedNotesLast,
    totalUnread,
  });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = addFriendSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid username" },
        { status: 400 }
      );
    }

    const cleanUsername = parsed.data.username.replace(/^@+/, "").toLowerCase();
    if (cleanUsername === user.username.toLowerCase()) {
      return NextResponse.json(
        {
          error:
            "That's your own username! Use Saved Notes to message yourself between PC & phone.",
        },
        { status: 400 }
      );
    }

    const target = await prisma.user.findUnique({
      where: { username: cleanUsername },
      select: USER_SELECT,
    });
    if (!target) {
      return NextResponse.json(
        { error: `No VORTEX user found with username @${cleanUsername}` },
        { status: 404 }
      );
    }

    const existing = await prisma.friendship.findFirst({
      where: {
        OR: [
          { requesterId: user.id, addresseeId: target.id },
          { requesterId: target.id, addresseeId: user.id },
        ],
      },
    });

    if (existing) {
      if (existing.status === "ACCEPTED") {
        return NextResponse.json(
          { error: `You are already friends with @${target.username}` },
          { status: 409 }
        );
      }
      // If they already sent us a request, accept it immediately!
      if (existing.requesterId === target.id) {
        const accepted = await prisma.friendship.update({
          where: { id: existing.id },
          data: { status: "ACCEPTED" },
        });
        return NextResponse.json({
          friendship: accepted,
          autoAccepted: true,
          message: `You and @${target.username} are now friends!`,
        });
      }
      return NextResponse.json(
        { error: `Friend request already sent to @${target.username}` },
        { status: 409 }
      );
    }

    const friendship = await prisma.friendship.create({
      data: {
        requesterId: user.id,
        addresseeId: target.id,
        status: "PENDING",
      },
    });

    return NextResponse.json(
      {
        friendship,
        message: `Friend request sent to @${target.username}`,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Add friend error:", err);
    return NextResponse.json(
      { error: "Failed to send friend request" },
      { status: 500 }
    );
  }
}
