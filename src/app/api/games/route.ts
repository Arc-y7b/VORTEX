import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const createGameSchema = z.object({
  slug: z.string().trim().optional().nullable(),
  title: z.string().trim().min(1, "Title is required").max(80),
  category: z.enum(["GAME", "LAUNCHER", "WEB_CLOUD"]).default("GAME"),
  platform: z.string().trim().default("CUSTOM"),
  description: z.string().trim().max(500).optional().nullable(),
  coverUrl: z.string().trim().max(500).optional().nullable(),
  bannerUrl: z.string().trim().max(500).optional().nullable(),
  accentColor: z.string().trim().default("#06b6d4"),
  launchUri: z.string().trim().max(500).optional().nullable(),
  executablePath: z.string().trim().max(500).optional().nullable(),
  launchArgs: z.string().trim().max(500).optional().nullable(),
  savePath: z.string().trim().max(500).optional().nullable(),
  autoSyncSaves: z.boolean().optional().default(true),
  isFavorite: z.boolean().optional().default(false),
  linkedAccountId: z.string().trim().optional().nullable(),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const games = await prisma.game.findMany({
    where: { userId: user.id },
    include: {
      linkedAccount: true,
      deviceConfigs: true,
      cloudSaves: {
        orderBy: { createdAt: "desc" },
        take: 3,
        include: {
          device: { select: { id: true, name: true, platform: true } },
        },
      },
      _count: {
        select: { cloudSaves: true, launchJobs: true },
      },
    },
    orderBy: [{ isFavorite: "desc" }, { lastPlayedAt: "desc" }, { createdAt: "desc" }],
  });

  return NextResponse.json({ games });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = createGameSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid game data" },
        { status: 400 }
      );
    }

    const data = parsed.data;

    if (data.linkedAccountId) {
      const account = await prisma.linkedAccount.findFirst({
        where: { id: data.linkedAccountId, userId: user.id },
      });
      if (!account) {
        return NextResponse.json(
          { error: "Linked account not found" },
          { status: 404 }
        );
      }
    }

    const game = await prisma.game.create({
      data: {
        userId: user.id,
        slug: data.slug || null,
        title: data.title,
        category: data.category,
        platform: data.platform,
        description: data.description || null,
        coverUrl: data.coverUrl || null,
        bannerUrl: data.bannerUrl || null,
        accentColor: data.accentColor || "#06b6d4",
        launchUri: data.launchUri || null,
        executablePath: data.executablePath || null,
        launchArgs: data.launchArgs || null,
        savePath: data.savePath || null,
        autoSyncSaves: data.autoSyncSaves,
        isFavorite: data.isFavorite,
        linkedAccountId: data.linkedAccountId || null,
      },
      include: {
        linkedAccount: true,
        deviceConfigs: true,
        cloudSaves: {
          orderBy: { createdAt: "desc" },
          take: 3,
        },
        _count: {
          select: { cloudSaves: true, launchJobs: true },
        },
      },
    });

    return NextResponse.json({ game }, { status: 201 });
  } catch (err) {
    console.error("Create game error:", err);
    return NextResponse.json(
      { error: "Failed to add game" },
      { status: 500 }
    );
  }
}
