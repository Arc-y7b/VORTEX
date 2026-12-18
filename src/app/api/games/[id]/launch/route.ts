import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { launchLocalProgram } from "@/lib/launcher";
import { prisma } from "@/lib/prisma";
import { getClientContext } from "@/lib/request-context";

const launchSchema = z.object({
  mode: z.enum(["COMPANION", "PROTOCOL", "WEB", "LOCAL"]).default("PROTOCOL"),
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
    return NextResponse.json(
      { error: "Invalid launch options" },
      { status: 400 }
    );
  }

  const { mode, deviceId, syncSavesBefore } = parsed.data;

  // 1. Companion remote/paired device launch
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
          game: {
            select: { id: true, title: true, platform: true, accentColor: true },
          },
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

  // 2. Direct Local Executable / Steam launch (ONLY when on local host PC)
  const isSteamUri = Boolean(game.launchUri && /^steam:\/\//i.test(game.launchUri));
  if (mode === "LOCAL" || isSteamUri || (!game.launchUri && game.executablePath)) {
    const ctx = await getClientContext();
    if (!ctx.isLocalhost) {
      return NextResponse.json(
        {
          error: ctx.isMobile
            ? "Select a paired PC in the top bar to remotely launch this game from mobile."
            : "Select this computer's paired VORTEX Companion in the top bar to launch games on this machine.",
        },
        { status: 403 }
      );
    }

    const now = new Date();
    try {
      const result = await launchLocalProgram({
        gameId: game.id,
        executablePath: game.executablePath,
        launchUri: game.launchUri,
        launchArgs: game.launchArgs,
        linkedAccount: game.linkedAccount,
      });

      const [job] = await prisma.$transaction([
        prisma.launchJob.create({
          data: {
            userId: user.id,
            gameId: game.id,
            mode: "LOCAL",
            status: "COMPLETED",
            syncSavesBefore: false,
            startedAt: now,
            endedAt: now,
            message: `${result.summary}${
              game.linkedAccount ? ` (${game.linkedAccount.handle})` : ""
            }`,
          },
          include: {
            game: {
              select: { id: true, title: true, platform: true, accentColor: true },
            },
            device: { select: { id: true, name: true, platform: true } },
          },
        }),
        prisma.game.update({
          where: { id: game.id },
          data: {
            launchCount: { increment: 1 },
            lastPlayedAt: now,
            ...(result.launchedUri && !game.launchUri
              ? { launchUri: result.launchedUri }
              : {}),
          },
        }),
      ]);

      return NextResponse.json({
        job,
        launchedLocally: true,
        command: result.summary,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to launch app";
      await prisma.launchJob.create({
        data: {
          userId: user.id,
          gameId: game.id,
          mode: "LOCAL",
          status: "FAILED",
          syncSavesBefore: false,
          startedAt: now,
          endedAt: now,
          message: msg.slice(0, 280),
        },
      });
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  }

  // 3. Direct Protocol or Web URL launch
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
            ? `Opened web/cloud session (${game.launchUri || "URL"})`
            : `Dispatched protocol launch (${game.launchUri || game.title})`,
      },
      include: {
        game: {
          select: { id: true, title: true, platform: true, accentColor: true },
        },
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
