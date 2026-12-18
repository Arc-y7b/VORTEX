import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const sendMessageSchema = z.object({
  recipientId: z.string().min(1),
  content: z
    .string()
    .trim()
    .min(1, "Message cannot be empty")
    .max(2000, "Message is too long (max 2000 characters)"),
});

async function canChatWith(userId: string, peerId: string): Promise<boolean> {
  if (userId === peerId) return true; // Saved Notes / Self-Chat
  const friendship = await prisma.friendship.findFirst({
    where: {
      status: "ACCEPTED",
      OR: [
        { requesterId: userId, addresseeId: peerId },
        { requesterId: peerId, addresseeId: userId },
      ],
    },
  });
  return Boolean(friendship);
}

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const peerId = searchParams.get("peerId") || user.id;

  const allowed = await canChatWith(user.id, peerId);
  if (!allowed) {
    return NextResponse.json(
      { error: "You can only chat with accepted friends" },
      { status: 403 }
    );
  }

  // Mark incoming messages from this peer as read
  if (peerId !== user.id) {
    await prisma.chatMessage.updateMany({
      where: {
        senderId: peerId,
        recipientId: user.id,
        readAt: null,
      },
      data: { readAt: new Date() },
    });
  }

  const messages = await prisma.chatMessage.findMany({
    where:
      peerId === user.id
        ? { senderId: user.id, recipientId: user.id }
        : {
            OR: [
              { senderId: user.id, recipientId: peerId },
              { senderId: peerId, recipientId: user.id },
            ],
          },
    include: {
      sender: {
        select: {
          id: true,
          username: true,
          displayName: true,
          avatarColor: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
    take: 200,
  });

  return NextResponse.json({ messages });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = sendMessageSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid message" },
        { status: 400 }
      );
    }

    const { recipientId, content } = parsed.data;
    const allowed = await canChatWith(user.id, recipientId);
    if (!allowed) {
      return NextResponse.json(
        { error: "You can only send messages to accepted friends" },
        { status: 403 }
      );
    }

    const message = await prisma.chatMessage.create({
      data: {
        senderId: user.id,
        recipientId,
        content,
        readAt: recipientId === user.id ? new Date() : null,
      },
      include: {
        sender: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarColor: true,
          },
        },
      },
    });

    return NextResponse.json({ message }, { status: 201 });
  } catch (err) {
    console.error("Send message error:", err);
    return NextResponse.json(
      { error: "Failed to send message" },
      { status: 500 }
    );
  }
}
