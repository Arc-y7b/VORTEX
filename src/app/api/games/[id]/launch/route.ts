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

  const ctx = await getClientContext();
  if (ctx.isMobile) {
    return NextResponse.json(
      {
        error:
          "Playing games is only available on PC or laptop. On mobile, use Update Game to keep your library up to date.",
      },
      { status: 403 }
    );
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

  // Extract any universal protocol URI (from launchUri or launchArgs like "steam://rungameid/...")
  const argUri =
    game.launchArgs?.match(/[a-z][a-z0-9+.-]*:\/\/\S+/i)?.[0] || null;
  const resolvedUri = game.launchUri || argUri;

  // 2. Direct Local Executable / Steam launch (ONLY when sitting at local host PC)
  const isSteamUri = Boolean(resolvedUri && /^steam:\/\//i.test(resolvedUri));
  if (
    mode === "LOCAL" ||
    (ctx.isLocalhost && isSteamUri) ||
    (!resolvedUri && game.executablePath)
  ) {
    if (!ctx.isLocalhost) {
      return NextResponse.json(
        {
          error: ctx.isMobile
            ? "Select a paired PC in the top bar to remotely launch this game from mobile."
            : "Select this computer's paired VORTEX Companion in the top bar to launch local executables on this machine.",
        },
        { status: 403 }
      );
    }

    const now = new Date();
    try {
      const result = await launchLocalProgram({
        gameId: game.id,
        executablePath: game.executablePath,
        launchUri: resolvedUri,
        launchArgs: game.launchArgs,
        linkedAccount: game.linkedAccount,
      });

      const persistedUri = result.launchedUri || resolvedUri;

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
            ...(persistedUri && !game.launchUri
              ? { launchUri: persistedUri }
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

  // 3. Direct Protocol or Web URL launch (works across ANY Windows, macOS, or Linux device!)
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
            ? `Opened web/cloud session (${resolvedUri || "URL"})`
            : `Dispatched cross-device launch (${resolvedUri || game.title})`,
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
        ...(resolvedUri && !game.launchUri ? { launchUri: resolvedUri } : {}),
      },
    }),
  ]);

  return NextResponse.json({
    job,
    launchUri: resolvedUri,
    linkedAccount: game.linkedAccount,
  });
}
