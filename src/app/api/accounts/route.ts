import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const createAccountSchema = z.object({
  platform: z.string().trim().min(1).max(32),
  accountLabel: z.string().trim().min(1, "Label is required").max(60),
  handle: z.string().trim().min(1, "Username / Gamertag is required").max(80),
  profileId: z.string().trim().max(120).optional().nullable(),
  launchFlagTemplate: z.string().trim().max(200).optional().nullable(),
  sessionStatus: z.enum(["ACTIVE", "SYNCED", "NEEDS_SIGNIN"]).default("SYNCED"),
  notes: z.string().trim().max(300).optional().nullable(),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const accounts = await prisma.linkedAccount.findMany({
    where: { userId: user.id },
    include: {
      _count: { select: { games: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ accounts });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = createAccountSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid account data" },
        { status: 400 }
      );
    }

    const account = await prisma.linkedAccount.create({
      data: {
        userId: user.id,
        platform: parsed.data.platform,
        accountLabel: parsed.data.accountLabel,
        handle: parsed.data.handle,
        profileId: parsed.data.profileId || null,
        launchFlagTemplate: parsed.data.launchFlagTemplate || null,
        sessionStatus: parsed.data.sessionStatus,
        notes: parsed.data.notes || null,
      },
      include: {
        _count: { select: { games: true } },
      },
    });

    return NextResponse.json({ account }, { status: 201 });
  } catch (err) {
    console.error("Create account error:", err);
    return NextResponse.json(
      { error: "Failed to link account" },
      { status: 500 }
    );
  }
}
