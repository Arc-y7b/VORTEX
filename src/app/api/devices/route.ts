import { NextResponse } from "next/server";
import { z } from "zod";
import { generatePairingToken, getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const createDeviceSchema = z.object({
  name: z.string().trim().min(1, "Device name is required").max(50),
  platform: z.enum(["WINDOWS", "MACOS", "LINUX", "UNKNOWN"]).default("UNKNOWN"),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const devices = await prisma.device.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
  });

  const now = Date.now();
  const hydrated = devices.map((d) => {
    const isFresh =
      d.lastSeenAt && now - new Date(d.lastSeenAt).getTime() < 35_000;
    return {
      id: d.id,
      name: d.name,
      platform: d.platform,
      hostname: d.hostname,
      status: isFresh ? (d.status === "IN_GAME" ? "IN_GAME" : "ONLINE") : "OFFLINE",
      detectedAppsJson: d.detectedAppsJson,
      lastSeenAt: d.lastSeenAt,
      createdAt: d.createdAt,
    };
  });

  return NextResponse.json({ devices: hydrated });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = createDeviceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid device name" },
        { status: 400 }
      );
    }

    const pairingToken = generatePairingToken();
    const device = await prisma.device.create({
      data: {
        userId: user.id,
        name: parsed.data.name,
        platform: parsed.data.platform,
        pairingToken,
        status: "OFFLINE",
      },
    });

    return NextResponse.json({ device }, { status: 201 });
  } catch (err) {
    console.error("Create device error:", err);
    return NextResponse.json(
      { error: "Failed to create device" },
      { status: 500 }
    );
  }
}
