import { NextResponse } from "next/server";
import { z } from "zod";
import { getDeviceFromAuthHeader } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const updateJobSchema = z.object({
  status: z.enum([
    "SYNCING_SAVES",
    "LAUNCHING",
    "RUNNING",
    "COMPLETED",
    "FAILED",
  ]),
  message: z.string().max(300).optional(),
  playtimeMinutesDelta: z.number().int().min(0).max(1440).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const device = await getDeviceFromAuthHeader(req.headers.get("authorization"));
  if (!device) {
    return NextResponse.json({ error: "Invalid device token" }, { status: 401 });
  }

  const { id } = await context.params;
  const job = await prisma.launchJob.findFirst({
    where: { id, deviceId: device.id },
  });
  if (!job) {
    return NextResponse.json({ error: "Launch job not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = updateJobSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid job update" }, { status: 400 });
  }

  const { status, message, playtimeMinutesDelta } = parsed.data;
  const now = new Date();

  const updated = await prisma.launchJob.update({
    where: { id: job.id },
    data: {
      status,
      message: message ?? job.message,
      startedAt:
        !job.startedAt && (status === "LAUNCHING" || status === "RUNNING")
          ? now
          : job.startedAt,
      endedAt:
        status === "COMPLETED" || status === "FAILED" ? now : job.endedAt,
    },
  });

  if (job.mode === "UPDATE" && status === "COMPLETED") {
    await prisma.game.update({
      where: { id: job.gameId },
      data: {
        updateStatus: "UP_TO_DATE",
        lastUpdateCheckAt: now,
      },
    });
  }

  if (playtimeMinutesDelta && playtimeMinutesDelta > 0) {
    await prisma.game.update({
      where: { id: job.gameId },
      data: {
        playtimeMinutes: { increment: playtimeMinutesDelta },
      },
    });
  }

  await prisma.device.update({
    where: { id: device.id },
    data: {
      status: status === "RUNNING" ? "IN_GAME" : "ONLINE",
      lastSeenAt: now,
    },
  });

  return NextResponse.json({ job: updated });
}
