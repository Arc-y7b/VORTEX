import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const launchSchema = z.object({
  mode: z.enum(["COMPANION", "PROTOCOL", "WEB"]).default("PROTOCOL"),
  deviceId: z.string().optional().nullable(),
  syncSavesBefore: z.boolean().optional().default(true),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const game = await prisma.game.findFirst({
    where: { id, userId: user.id },
    include: { linkedAccount: true },
  });

  if (!game) {
    return NextResponse.json({ error: "Game not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = launchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid launch options" }, { status: 400 });
  }

  const { mode, deviceId, syncSavesBefore } = parsed.data;

  if (mode === "COMPANION") {
    if (!deviceId) {
      return NextResponse.json(
        { error: "Select a paired device to launch via VORTEX Companion" },
        { status: 400 }
      );
    }

    const device = await prisma.device.findFirst({
      where: { id: deviceId, userId: user.id },
    });
    if (!device) {
      return NextResponse.json({ error: "Device not found" }, { status: 404 });
    }

    const [job] = await prisma.$transaction([
      prisma.launchJob.create({
        data: {
          userId: user.id,
          gameId: game.id,
          deviceId: device.id,
          mode: "COMPANION",
          status: "QUEUED",
          syncSavesBefore: syncSavesBefore && game.autoSyncSaves,
          message: `Queued for ${device.name}${
            game.linkedAccount ? ` as ${game.linkedAccount.handle}` : ""
          }`,
        },
        include: {
          game: { select: { id: true, title: true, platform: true, accentColor: true } },
          device: { select: { id: true, name: true, platform: true } },
        },
      }),
      prisma.game.update({
        where: { id: game.id },
        data: {
          launchCount: { increment: 1 },
          lastPlayedAt: new Date(),
        },
      }),
    ]);

    return NextResponse.json({ job, launchUri: game.launchUri });
  }

  // Direct Protocol or Web launch
  const now = new Date();
  const [job] = await prisma.$transaction([
    prisma.launchJob.create({
      data: {
        userId: user.id,
        gameId: game.id,
        mode,
        status: "COMPLETED",
        syncSavesBefore: false,
        startedAt: now,
        endedAt: now,
        message:
          mode === "WEB"
            ? `Opened cloud/web session (${game.launchUri || "URL"})`
            : `Dispatched protocol launch (${game.launchUri || game.title})`,
      },
      include: {
        game: { select: { id: true, title: true, platform: true, accentColor: true } },
        device: { select: { id: true, name: true, platform: true } },
      },
    }),
    prisma.game.update({
      where: { id: game.id },
      data: {
        launchCount: { increment: 1 },
        lastPlayedAt: now,
      },
    }),
  ]);

  return NextResponse.json({
    job,
    launchUri: game.launchUri,
    linkedAccount: game.linkedAccount,
  });
}
