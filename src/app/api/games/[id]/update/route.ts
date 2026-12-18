import { spawn } from "child_process";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { findSteamAppIdForPath } from "@/lib/launcher";
import { prisma } from "@/lib/prisma";
import { getClientContext } from "@/lib/request-context";

const updateSchema = z.object({
  deviceId: z.string().optional().nullable(),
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
  });
  if (!game) {
    return NextResponse.json({ error: "Game not found" }, { status: 404 });
  }

  const ctx = await getClientContext();
  const body = await req.json().catch(() => ({}));
  const parsed = updateSchema.safeParse(body);
  const requestedDeviceId = parsed.success ? parsed.data.deviceId || null : null;

  const now = new Date();

  // Extract Steam AppID if this is a Steam game
  const uriSteamId =
    game.launchUri?.match(/steam:\/\/rungameid\/(\d+)/i)?.[1] ||
    game.launchArgs?.match(/steam:\/\/rungameid\/(\d+)/i)?.[1] ||
    null;
  const pathSteamId =
    !uriSteamId && game.executablePath
      ? await findSteamAppIdForPath(game.executablePath)
      : null;
  const steamAppId = uriSteamId || pathSteamId;

  // Case 1: Mobile OR explicitly targeting a paired PC -> Queue remote update
  if (ctx.isMobile || requestedDeviceId || !ctx.isLocalhost) {
    let targetDevice = requestedDeviceId
      ? await prisma.device.findFirst({
          where: { id: requestedDeviceId, userId: user.id },
        })
      : null;

    // On mobile, if no specific device was picked, auto-pick an online paired PC if one exists
    if (!targetDevice) {
      const devices = await prisma.device.findMany({
        where: { userId: user.id },
        orderBy: { lastSeenAt: "desc" },
      });
      targetDevice =
        devices.find(
          (d) =>
            d.lastSeenAt &&
            Date.now() - new Date(d.lastSeenAt).getTime() < 35_000
        ) || null;
    }

    const message = targetDevice
      ? `Update queued for ${targetDevice.name}${
          steamAppId ? ` (Steam App ${steamAppId})` : ""
        }`
      : `Update queued from ${ctx.isMobile ? "mobile" : "remote device"} — ready when you open VORTEX on your PC`;

    const [job, updatedGame] = await prisma.$transaction([
      prisma.launchJob.create({
        data: {
          userId: user.id,
          gameId: game.id,
          deviceId: targetDevice?.id || null,
          mode: "UPDATE",
          status: targetDevice ? "QUEUED" : "COMPLETED",
          syncSavesBefore: false,
          message,
          startedAt: now,
          endedAt: targetDevice ? null : now,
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
          updateStatus: "UPDATE_QUEUED",
          lastUpdateCheckAt: now,
        },
      }),
    ]);

    return NextResponse.json({
      job,
      updateStatus: updatedGame.updateStatus,
      lastUpdateCheckAt: updatedGame.lastUpdateCheckAt,
      message,
    });
  }

  // Case 2: Running directly on the local PC -> trigger local updater & mark UP_TO_DATE
  let summary = `Checked for updates for ${game.title}`;
  try {
    if (steamAppId) {
      const steamUri = `steam://validate/${steamAppId}`;
      const bin = process.platform === "linux" ? "steam" : process.platform === "darwin" ? "open" : "cmd";
      const args =
        process.platform === "win32"
          ? ["/c", "start", "", steamUri]
          : [steamUri];
      const child = spawn(bin, args, { detached: true, stdio: "ignore" });
      child.on("error", () => {});
      child.unref();
      summary = `Triggered Steam update/verify (${steamUri})`;
    } else if (
      process.platform === "linux" &&
      game.executablePath?.includes("flatpak") &&
      game.launchArgs
    ) {
      const appId = game.launchArgs
        .split(/\s+/)
        .find((a) => a.includes(".") && !a.startsWith("-"));
      if (appId) {
        const child = spawn("flatpak", ["update", "-y", appId], {
          detached: true,
          stdio: "ignore",
        });
        child.on("error", () => {});
        child.unref();
        summary = `Triggered Flatpak update for ${appId}`;
      }
    }
  } catch {
    // non-fatal, still clear queued flag
  }

  const [job, updatedGame] = await prisma.$transaction([
    prisma.launchJob.create({
      data: {
        userId: user.id,
        gameId: game.id,
        mode: "UPDATE",
        status: "COMPLETED",
        syncSavesBefore: false,
        startedAt: now,
        endedAt: now,
        message: summary,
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
        updateStatus: "UP_TO_DATE",
        lastUpdateCheckAt: now,
      },
    }),
  ]);

  return NextResponse.json({
    job,
    updateStatus: updatedGame.updateStatus,
    lastUpdateCheckAt: updatedGame.lastUpdateCheckAt,
    message: summary,
  });
}
