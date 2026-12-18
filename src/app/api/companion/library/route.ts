import { NextResponse } from "next/server";
import { getDeviceFromAuthHeader } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  const device = await getDeviceFromAuthHeader(req.headers.get("authorization"));
  if (!device) {
    return NextResponse.json({ error: "Invalid device token" }, { status: 401 });
  }

  const games = await prisma.game.findMany({
    where: { userId: device.userId },
    include: {
      linkedAccount: true,
      deviceConfigs: { where: { deviceId: device.id } },
      cloudSaves: { orderBy: { createdAt: "desc" }, take: 1 },
    },
    orderBy: { title: "asc" },
  });

  return NextResponse.json({
    device: { id: device.id, name: device.name },
    games: games.map((g) => ({
      id: g.id,
      title: g.title,
      platform: g.platform,
      category: g.category,
      launchUri: g.launchUri,
      executablePath: g.deviceConfigs[0]?.executablePath || g.executablePath,
      savePath: g.deviceConfigs[0]?.savePath || g.savePath,
      autoSyncSaves: g.autoSyncSaves,
      linkedAccount: g.linkedAccount?.handle || null,
      latestSaveId: g.cloudSaves[0]?.id || null,
    })),
  });
}
