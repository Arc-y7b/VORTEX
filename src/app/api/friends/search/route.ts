import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const rawQuery = (searchParams.get("q") || "").trim().replace(/^@+/, "");

  // Fetch all friendships involving current user to annotate status
  const friendships = await prisma.friendship.findMany({
    where: {
      OR: [{ requesterId: user.id }, { addresseeId: user.id }],
    },
  });

  const relationMap = new Map<
    string,
    { id: string; relation: "FRIENDS" | "PENDING_SENT" | "PENDING_RECEIVED" }
  >();
  for (const f of friendships) {
    const otherId = f.requesterId === user.id ? f.addresseeId : f.requesterId;
    if (f.status === "ACCEPTED") {
      relationMap.set(otherId, { id: f.id, relation: "FRIENDS" });
    } else if (f.requesterId === user.id) {
      relationMap.set(otherId, { id: f.id, relation: "PENDING_SENT" });
    } else {
      relationMap.set(otherId, { id: f.id, relation: "PENDING_RECEIVED" });
    }
  }

  const users = await prisma.user.findMany({
    where: {
      id: { not: user.id },
      ...(rawQuery
        ? {
            OR: [
              { username: { contains: rawQuery.toLowerCase(), mode: "insensitive" } },
              { displayName: { contains: rawQuery, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      username: true,
      displayName: true,
      avatarColor: true,
    },
    orderBy: { username: "asc" },
    take: 20,
  });

  return NextResponse.json({
    users: users.map((u) => {
      const rel = relationMap.get(u.id);
      return {
        ...u,
        friendshipId: rel?.id || null,
        relation: rel?.relation || "NONE",
      };
    }),
  });
}
