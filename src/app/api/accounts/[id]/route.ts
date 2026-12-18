import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const updateAccountSchema = z.object({
  accountLabel: z.string().trim().min(1).max(60).optional(),
  handle: z.string().trim().min(1).max(80).optional(),
  profileId: z.string().trim().max(120).optional().nullable(),
  launchFlagTemplate: z.string().trim().max(200).optional().nullable(),
  sessionStatus: z.enum(["ACTIVE", "SYNCED", "NEEDS_SIGNIN"]).optional(),
  notes: z.string().trim().max(300).optional().nullable(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await prisma.linkedAccount.findFirst({
    where: { id, userId: user.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Account not found" }, { status: 404 });
  }

  const body = await req.json();
  const parsed = updateAccountSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid update" },
      { status: 400 }
    );
  }

  const account = await prisma.linkedAccount.update({
    where: { id: existing.id },
    data: parsed.data,
    include: { _count: { select: { games: true } } },
  });

  return NextResponse.json({ account });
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
  const existing = await prisma.linkedAccount.findFirst({
    where: { id, userId: user.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Account not found" }, { status: 404 });
  }

  await prisma.linkedAccount.delete({ where: { id: existing.id } });
  return NextResponse.json({ ok: true });
}
