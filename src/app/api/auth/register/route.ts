import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  createSessionToken,
  hashPassword,
  setSessionCookie,
} from "@/lib/auth";
import { CATALOG_PRESETS } from "@/lib/catalog";

const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters")
    .max(24, "Username must be 24 characters or fewer")
    .regex(/^[a-zA-Z0-9_-]+$/, "Letters, numbers, _ and - only"),
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  displayName: z.string().trim().min(1).max(40).optional(),
  seedStarterLibrary: z.boolean().optional().default(true),
});

const AVATAR_COLORS = ["#06b6d4", "#8b5cf6", "#3b82f6", "#10b981", "#f43f5e", "#f59e0b"];

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const { username, email, password, displayName, seedStarterLibrary } =
      parsed.data;

    const existing = await prisma.user.findFirst({
      where: {
        OR: [
          { username: username.toLowerCase() },
          { email: email.toLowerCase() },
        ],
      },
    });

    if (existing) {
      return NextResponse.json(
        { error: "Username or email is already registered" },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(password);
    const avatarColor =
      AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];

    const user = await prisma.user.create({
      data: {
        username: username.toLowerCase(),
        email: email.toLowerCase(),
        passwordHash,
        displayName: displayName || username,
        avatarColor,
      },
      select: {
        id: true,
        username: true,
        email: true,
        displayName: true,
        avatarColor: true,
        createdAt: true,
      },
    });

    if (seedStarterLibrary) {
      const starterSlugs = ["roblox", "minecraft", "epic-games-launcher"];
      const starters = CATALOG_PRESETS.filter((p) =>
        starterSlugs.includes(p.slug)
      );
      await prisma.game.createMany({
        data: starters.map((preset) => ({
          userId: user.id,
          slug: preset.slug,
          title: preset.title,
          category: preset.category,
          platform: preset.platform,
          description: preset.description,
          accentColor: preset.accentColor,
          launchUri: preset.launchUri,
          executablePath:
            preset.defaultExecutablePaths.WINDOWS ||
            preset.defaultExecutablePaths.LINUX ||
            null,
          savePath:
            preset.defaultSavePaths.WINDOWS ||
            preset.defaultSavePaths.LINUX ||
            null,
          autoSyncSaves: Boolean(
            preset.defaultSavePaths.WINDOWS || preset.defaultSavePaths.LINUX
          ),
        })),
      });
    }

    const token = await createSessionToken({
      userId: user.id,
      username: user.username,
    });
    await setSessionCookie(token);

    return NextResponse.json({ user }, { status: 201 });
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json(
      { error: "Failed to create account" },
      { status: 500 }
    );
  }
}
