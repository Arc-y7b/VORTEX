import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { deleteCloudArchive } from "@/lib/storage";

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const save = await prisma.cloudSave.findFirst({
    where: { id, userId: user.id },
  });
  if (!save) {
    return NextResponse.json({ error: "Save not found" }, { status: 404 });
  }

  await deleteCloudArchive(save.storagePath);
  await prisma.cloudSave.delete({ where: { id: save.id } });
  return NextResponse.json({ ok: true });
}
