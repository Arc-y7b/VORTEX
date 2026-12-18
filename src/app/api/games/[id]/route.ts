import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { deleteCloudArchive } from "@/lib/storage";

const updateGameSchema = z.object({
  title: z.string().trim().min(1).max(80).optional(),
  category: z.enum(["GAME", "LAUNCHER", "WEB_CLOUD"]).optional(),
  platform: z.string().trim().optional(),
  description: z.string().trim().max(500).optional().nullable(),
  coverUrl: z.string().trim().max(500).optional().nullable(),
  bannerUrl: z.string().trim().max(500).optional().nullable(),
  accentColor: z.string().trim().optional(),
  launchUri: z.string().trim().max(500).optional().nullable(),
  executablePath: z.string().trim().max(500).optional().nullable(),
  launchArgs: z.string().trim().max(500).optional().nullable(),
  savePath: z.string().trim().max(500).optional().nullable(),
  autoSyncSaves: z.boolean().optional(),
  isFavorite: z.boolean().optional(),
  linkedAccountId: z.string().trim().optional().nullable(),
  deviceConfig: z
    .object({
      deviceId: z.string(),
      executablePath: z.string().trim().max(500).optional().nullable(),
      savePath: z.string().trim().max(500).optional().nullable(),
      isInstalled: z.boolean().optional(),
    })
    .optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;

  const game = await prisma.game.findFirst({
    where: { id, userId: user.id },
    include: {
      linkedAccount: true,
      deviceConfigs: true,
      cloudSaves: {
        orderBy: { createdAt: "desc" },
        include: {
          device: { select: { id: true, name: true, platform: true } },
        },
      },
      launchJobs: {
        orderBy: { createdAt: "desc" },
        take: 10,
        include: {
          device: { select: { id: true, name: true, platform: true } },
        },
      },
      _count: {
        select: { cloudSaves: true, launchJobs: true },
      },
    },
  });

  if (!game) {
    return NextResponse.json({ error: "Game not found" }, { status: 404 });
  }

  return NextResponse.json({ game });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await prisma.game.findFirst({
    where: { id, userId: user.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Game not found" }, { status: 404 });
  }

  try {
    const body = await req.json();
    const parsed = updateGameSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update payload" },
        { status: 400 }
      );
    }

    const { deviceConfig, ...gameFields } = parsed.data;

    if (gameFields.linkedAccountId) {
      const account = await prisma.linkedAccount.findFirst({
        where: { id: gameFields.linkedAccountId, userId: user.id },
      });
      if (!account) {
        return NextResponse.json(
          { error: "Linked account not found" },
          { status: 404 }
        );
      }
    }

    if (deviceConfig) {
      const device = await prisma.device.findFirst({
        where: { id: deviceConfig.deviceId, userId: user.id },
      });
      if (!device) {
        return NextResponse.json(
          { error: "Device not found" },
          { status: 404 }
        );
      }
      await prisma.deviceGameConfig.upsert({
        where: {
          deviceId_gameId: {
            deviceId: device.id,
            gameId: existing.id,
          },
        },
        update: {
          executablePath: deviceConfig.executablePath ?? undefined,
          savePath: deviceConfig.savePath ?? undefined,
          isInstalled: deviceConfig.isInstalled ?? true,
        },
        create: {
          deviceId: device.id,
          gameId: existing.id,
          executablePath: deviceConfig.executablePath || null,
          savePath: deviceConfig.savePath || null,
          isInstalled: deviceConfig.isInstalled ?? true,
        },
      });
    }

    const updated = await prisma.game.update({
      where: { id: existing.id },
      data: gameFields,
      include: {
        linkedAccount: true,
        deviceConfigs: true,
        cloudSaves: {
          orderBy: { createdAt: "desc" },
          take: 5,
          include: {
            device: { select: { id: true, name: true, platform: true } },
          },
        },
        _count: {
          select: { cloudSaves: true, launchJobs: true },
        },
      },
    });

    return NextResponse.json({ game: updated });
  } catch (err) {
    console.error("Update game error:", err);
    return NextResponse.json(
      { error: "Failed to update game" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await prisma.game.findFirst({
    where: { id, userId: user.id },
    include: { cloudSaves: true },
  });

  if (!existing) {
    return NextResponse.json({ error: "Game not found" }, { status: 404 });
  }

  for (const save of existing.cloudSaves) {
    await deleteCloudArchive(save.storagePath);
  }

  await prisma.game.delete({ where: { id: existing.id } });
  return NextResponse.json({ ok: true });
}
