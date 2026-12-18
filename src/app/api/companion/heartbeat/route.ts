import { NextResponse } from "next/server";
import { getDeviceFromAuthHeader } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  const device = await getDeviceFromAuthHeader(req.headers.get("authorization"));
  if (!device) {
    return NextResponse.json({ error: "Invalid device token" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const platform =
    typeof body.platform === "string" ? body.platform.toUpperCase() : device.platform;
  const hostname =
    typeof body.hostname === "string" ? body.hostname : device.hostname;
  const status =
    body.status === "IN_GAME" ? "IN_GAME" : "ONLINE";
  const detectedAppsJson = Array.isArray(body.detectedApps)
    ? JSON.stringify(body.detectedApps)
    : undefined;

  await prisma.device.update({
    where: { id: device.id },
    data: {
      platform,
      hostname,
      status,
      lastSeenAt: new Date(),
      ...(detectedAppsJson !== undefined ? { detectedAppsJson } : {}),
    },
  });

  // Fetch queued launch jobs for this device
  const queuedJobs = await prisma.launchJob.findMany({
    where: {
      deviceId: device.id,
      status: "QUEUED",
    },
    include: {
      game: {
        include: {
          linkedAccount: true,
          deviceConfigs: {
            where: { deviceId: device.id },
          },
          cloudSaves: {
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
      },
    },
    orderBy: { createdAt: "asc" },
    take: 5,
  });

  const payloadJobs = queuedJobs.map((job) => {
    const override = job.game.deviceConfigs[0];
    const latestSave = job.game.cloudSaves[0] || null;
    return {
      id: job.id,
      mode: job.mode,
      syncSavesBefore: job.syncSavesBefore,
      game: {
        id: job.game.id,
        title: job.game.title,
        category: job.game.category,
        platform: job.game.platform,
        launchUri: job.game.launchUri,
        executablePath: override?.executablePath || job.game.executablePath,
        launchArgs: job.game.launchArgs,
        savePath: override?.savePath || job.game.savePath,
        autoSyncSaves: job.game.autoSyncSaves,
      },
      linkedAccount: job.game.linkedAccount
        ? {
            platform: job.game.linkedAccount.platform,
            accountLabel: job.game.linkedAccount.accountLabel,
            handle: job.game.linkedAccount.handle,
            profileId: job.game.linkedAccount.profileId,
            launchFlagTemplate: job.game.linkedAccount.launchFlagTemplate,
          }
        : null,
      latestSave: latestSave
        ? {
            id: latestSave.id,
            fileName: latestSave.fileName,
            checksum: latestSave.checksum,
            createdAt: latestSave.createdAt,
          }
        : null,
    };
  });

  const browseRequests = await prisma.browseRequest.findMany({
    where: {
      deviceId: device.id,
      status: "PENDING",
    },
    orderBy: { createdAt: "asc" },
    take: 5,
  });

  return NextResponse.json({
    ok: true,
    device: {
      id: device.id,
      name: device.name,
      owner: device.user.displayName,
    },
    jobs: payloadJobs,
    browseRequests: browseRequests.map((b) => ({
      id: b.id,
      dir: b.dir,
      showHidden: b.showHidden,
    })),
  });
}
