import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const msg = await prisma.chatMessage.findFirst({
    where: { id, senderId: user.id },
  });
  if (!msg) {
    return NextResponse.json({ error: "Message not found" }, { status: 404 });
  }

  await prisma.chatMessage.delete({ where: { id: msg.id } });
  return NextResponse.json({ ok: true });
}
