import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getClientContext } from "@/lib/request-context";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ctx = await getClientContext();
  if (ctx.isMobile) {
    return NextResponse.json(
      { error: "Browsing files is disabled on mobile for safety." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const device = await prisma.device.findFirst({
    where: { id, userId: user.id },
  });
  if (!device) {
    return NextResponse.json({ error: "Device not found" }, { status: 404 });
  }

  const isOnline =
    Boolean(device.lastSeenAt) &&
    Date.now() - new Date(device.lastSeenAt!).getTime() < 35_000;
  if (!isOnline) {
    return NextResponse.json(
      {
        error: `${device.name} is offline. Start the VORTEX Companion on ${device.name} to browse its files.`,
      },
      { status: 409 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const dir = typeof body.dir === "string" && body.dir.trim() ? body.dir.trim() : null;
  const showHidden = Boolean(body.showHidden);

  const browseReq = await prisma.browseRequest.create({
    data: {
      userId: user.id,
      deviceId: device.id,
      dir,
      showHidden,
      status: "PENDING",
    },
  });

  return NextResponse.json({ requestId: browseReq.id }, { status: 201 });
}

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const { searchParams } = new URL(req.url);
  const requestId = searchParams.get("requestId");
  if (!requestId) {
    return NextResponse.json({ error: "requestId is required" }, { status: 400 });
  }

  const browseReq = await prisma.browseRequest.findFirst({
    where: { id: requestId, deviceId: id, userId: user.id },
  });
  if (!browseReq) {
    return NextResponse.json({ error: "Browse request not found" }, { status: 404 });
  }

  if (browseReq.status === "PENDING") {
    return NextResponse.json({ status: "PENDING" });
  }

  if (browseReq.status === "FAILED") {
    return NextResponse.json({
      status: "FAILED",
      error: browseReq.errorMessage || "Failed to read folder on device",
    });
  }

  let data = null;
  if (browseReq.resultJson) {
    try {
      data = JSON.parse(browseReq.resultJson);
    } catch {
      data = null;
    }
  }

  return NextResponse.json({
    status: "COMPLETED",
    data,
  });
}
