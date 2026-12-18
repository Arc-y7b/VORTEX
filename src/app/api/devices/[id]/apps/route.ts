import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getClientContext } from "@/lib/request-context";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ctx = await getClientContext();
  if (ctx.isMobile) {
    return NextResponse.json(
      { error: "Adding or scanning games is disabled on mobile for safety." },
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

  let programs: unknown[] = [];
  if (device.detectedAppsJson) {
    try {
      const parsed = JSON.parse(device.detectedAppsJson);
      if (Array.isArray(parsed)) {
        // Support both full DetectedProgram objects and legacy string names
        programs = parsed.map((item, idx) =>
          typeof item === "string"
            ? {
                id: `${device.id}:legacy:${idx}`,
                name: item,
                location: `${device.name} (Auto-detected)`,
                executablePath: item,
                launchArgs: null,
                category: "GAME",
                platform: "CUSTOM",
                isGameHint: true,
                source: device.name,
              }
            : item
        );
      }
    } catch {
      programs = [];
    }
  }

  const isOnline =
    Boolean(device.lastSeenAt) &&
    Date.now() - new Date(device.lastSeenAt!).getTime() < 35_000;

  return NextResponse.json({
    device: {
      id: device.id,
      name: device.name,
      platform: device.platform,
      hostname: device.hostname,
      isOnline,
    },
    programs,
  });
}
