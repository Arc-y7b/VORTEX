import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ user: null }, { status: 401 });
  }

  const [gamesCount, devicesCount, accountsCount, savesCount] =
    await Promise.all([
      prisma.game.count({ where: { userId: user.id } }),
      prisma.device.count({ where: { userId: user.id } }),
      prisma.linkedAccount.count({ where: { userId: user.id } }),
      prisma.cloudSave.count({ where: { userId: user.id } }),
    ]);

  return NextResponse.json({
    user,
    stats: {
      gamesCount,
      devicesCount,
      accountsCount,
      savesCount,
    },
  });
}
