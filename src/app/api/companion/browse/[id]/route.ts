import { NextResponse } from "next/server";
import { getDeviceFromAuthHeader } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const device = await getDeviceFromAuthHeader(req.headers.get("authorization"));
  if (!device) {
    return NextResponse.json({ error: "Invalid device token" }, { status: 401 });
  }

  const { id } = await context.params;
  const browseReq = await prisma.browseRequest.findFirst({
    where: { id, deviceId: device.id },
  });
  if (!browseReq) {
    return NextResponse.json(
      { error: "Browse request not found" },
      { status: 404 }
    );
  }

  const body = await req.json().catch(() => ({}));
  if (body.error) {
    await prisma.browseRequest.update({
      where: { id: browseReq.id },
      data: {
        status: "FAILED",
        errorMessage: String(body.error).slice(0, 300),
      },
    });
    return NextResponse.json({ ok: true });
  }

  await prisma.browseRequest.update({
    where: { id: browseReq.id },
    data: {
      status: "COMPLETED",
      resultJson: JSON.stringify(body.data || {}),
    },
  });

  return NextResponse.json({ ok: true });
}
