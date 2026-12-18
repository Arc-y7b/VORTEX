import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const jobs = await prisma.launchJob.findMany({
    where: { userId: user.id },
    include: {
      game: { select: { id: true, title: true, platform: true, accentColor: true } },
      device: { select: { id: true, name: true, platform: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 25,
  });

  return NextResponse.json({ jobs });
}
