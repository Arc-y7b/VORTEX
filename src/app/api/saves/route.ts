import { NextResponse } from "next/server";
import { getDeviceFromAuthHeader, getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { saveCloudArchive } from "@/lib/storage";

export async function GET(req: Request) {
  const user = await getSessionUser();
  const device = user
    ? null
    : await getDeviceFromAuthHeader(req.headers.get("authorization"));

  const userId = user?.id || device?.userId;
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const gameId = searchParams.get("gameId");

  const saves = await prisma.cloudSave.findMany({
    where: {
      userId,
      ...(gameId ? { gameId } : {}),
    },
    include: {
      game: { select: { id: true, title: true, platform: true, accentColor: true } },
      device: { select: { id: true, name: true, platform: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ saves });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  const device = user
    ? null
    : await getDeviceFromAuthHeader(req.headers.get("authorization"));

  const userId = user?.id || device?.userId;
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const gameId = formData.get("gameId");
    const label = formData.get("label");
    const deviceIdField = formData.get("deviceId");

    if (!(file instanceof File) || typeof gameId !== "string") {
      return NextResponse.json(
        { error: "File and gameId are required" },
        { status: 400 }
      );
    }

    if (file.size > 100 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Save archive exceeds 100 MB limit" },
        { status: 413 }
      );
    }

    const game = await prisma.game.findFirst({
      where: { id: gameId, userId },
    });
    if (!game) {
      return NextResponse.json({ error: "Game not found" }, { status: 404 });
    }

    const resolvedDeviceId =
      device?.id ||
      (typeof deviceIdField === "string" && deviceIdField.length > 0
        ? deviceIdField
        : null);

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const stored = await saveCloudArchive({
      userId,
      gameId: game.id,
      originalName: file.name || `${game.title}-save.zip`,
      buffer,
    });

    const save = await prisma.cloudSave.create({
      data: {
        userId,
        gameId: game.id,
        deviceId: resolvedDeviceId,
        label:
          typeof label === "string" && label.trim().length > 0
            ? label.trim()
            : device
              ? `Synced from ${device.name}`
              : "Manual Cloud Backup",
        fileName: stored.fileName,
        storagePath: stored.storagePath,
        sizeBytes: stored.sizeBytes,
        checksum: stored.checksum,
      },
      include: {
        game: { select: { id: true, title: true, platform: true, accentColor: true } },
        device: { select: { id: true, name: true, platform: true } },
      },
    });

    return NextResponse.json({ save }, { status: 201 });
  } catch (err) {
    console.error("Upload cloud save error:", err);
    return NextResponse.json(
      { error: "Failed to upload cloud save" },
      { status: 500 }
    );
  }
}
