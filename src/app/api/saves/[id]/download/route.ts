import { NextResponse } from "next/server";
import { getDeviceFromAuthHeader, getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getClientContext } from "@/lib/request-context";
import { readCloudArchive } from "@/lib/storage";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  const device = user
    ? null
    : await getDeviceFromAuthHeader(req.headers.get("authorization"));

  if (user && !device) {
    const ctx = await getClientContext();
    if (ctx.isMobile) {
      return NextResponse.json(
        { error: "File downloads are disabled on mobile devices for safety." },
        { status: 403 }
      );
    }
  }

  const userId = user?.id || device?.userId;
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const save = await prisma.cloudSave.findFirst({
    where: { id, userId },
  });
  if (!save) {
    return NextResponse.json({ error: "Cloud save not found" }, { status: 404 });
  }

  try {
    const buffer = await readCloudArchive(save.storagePath);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${save.fileName}"`,
        "Content-Length": String(buffer.length),
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Save archive missing on server" },
      { status: 404 }
    );
  }
}
