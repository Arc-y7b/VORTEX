import { spawn } from "child_process";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getClientContext } from "@/lib/request-context";

const launchSchema = z.object({
  mode: z.enum(["COMPANION", "PROTOCOL", "WEB", "LOCAL"]).default("PROTOCOL"),
  deviceId: z.string().optional().nullable(),
  syncSavesBefore: z.boolean().optional().default(true),
});

function expandLocalPath(raw: string): string {
  let result = raw.trim();
  if (result.startsWith("~/") || result === "~") {
    result = path.join(os.homedir(), result.slice(1));
  }
  result = result.replace(/%([^%]+)%/g, (_m, envKey: string) => {
    return process.env[envKey] || `%${envKey}%`;
  });
  return result;
}

async function resolveCommand(
  executablePath: string,
  launchArgs: string | null,
  linkedAccount: {
    handle: string;
    profileId: string | null;
    launchFlagTemplate: string | null;
  } | null
): Promise<{ cmd: string; args: string[] }> {
  let cmd = expandLocalPath(executablePath);
  const extraArgs: string[] = [];

  if (cmd.endsWith(".desktop")) {
    try {
      const content = await fs.readFile(cmd, "utf-8");
      const m = content.match(/^Exec=(.*)$/m);
      if (m) {
        const cleaned = m[1].replace(/%[fFuUdDnNickvm]/g, "").trim();
        const parts = cleaned.split(/\s+/).filter(Boolean);
        if (parts.length > 0) {
          cmd = parts[0];
          extraArgs.push(...parts.slice(1));
        }
      }
    } catch {
      // fallback to raw path
    }
  }

  if (launchArgs) {
    extraArgs.push(...launchArgs.split(/\s+/).filter(Boolean));
  }

  if (linkedAccount?.launchFlagTemplate) {
    const interpolated = linkedAccount.launchFlagTemplate
      .replace(/\{\{handle\}\}/g, linkedAccount.handle)
      .replace(/\{\{profileId\}\}/g, linkedAccount.profileId || "");
    extraArgs.push(...interpolated.split(/\s+/).filter(Boolean));
  }

  return { cmd, args: extraArgs };
}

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

  // 2. Direct Local Executable launch (ONLY when sitting directly at the local host PC)
  if (mode === "LOCAL" || (!game.launchUri && game.executablePath)) {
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
    if (!game.executablePath) {
      return NextResponse.json(
        { error: "No executable path configured for this game" },
        { status: 400 }
      );
    }

    const now = new Date();
    try {
      const { cmd, args } = await resolveCommand(
        game.executablePath,
        game.launchArgs,
        game.linkedAccount
      );

      let child;
      if (process.platform === "darwin" && cmd.endsWith(".app")) {
        child = spawn("open", [cmd, ...(args.length ? ["--args", ...args] : [])], {
          detached: true,
          stdio: "ignore",
        });
      } else {
        child = spawn(cmd, args, {
          detached: true,
          stdio: "ignore",
        });
      }
      child.on("error", (err) => {
        console.error("Local spawn error:", err);
      });
      child.unref();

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
            message: `Launched ${cmd}${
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
          },
        }),
      ]);

      return NextResponse.json({
        job,
        launchedLocally: true,
        command: cmd,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to launch app";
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
