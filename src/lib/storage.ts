import crypto from "crypto";
import fs from "fs/promises";
import path from "path";

const STORAGE_ROOT = path.join(process.cwd(), "storage", "saves");

export async function saveCloudArchive(params: {
  userId: string;
  gameId: string;
  originalName: string;
  buffer: Buffer;
}) {
  const safeBase = params.originalName.replace(/[^a-zA-Z0-9._-]/g, "_");
  const stamp = Date.now();
  const fileName = `${stamp}-${safeBase || "save.zip"}`;
  const dir = path.join(STORAGE_ROOT, params.userId, params.gameId);
  await fs.mkdir(dir, { recursive: true });

  const fullPath = path.join(dir, fileName);
  await fs.writeFile(fullPath, params.buffer);

  const checksum = crypto
    .createHash("sha256")
    .update(params.buffer)
    .digest("hex");

  const relativePath = path.relative(STORAGE_ROOT, fullPath);
  return {
    fileName: safeBase || "save.zip",
    storagePath: relativePath,
    sizeBytes: params.buffer.length,
    checksum,
  };
}

export async function readCloudArchive(storagePath: string): Promise<Buffer> {
  const resolved = path.resolve(STORAGE_ROOT, storagePath);
  const rootResolved = path.resolve(STORAGE_ROOT);
  if (!resolved.startsWith(rootResolved + path.sep)) {
    throw new Error("Invalid save path");
  }
  return fs.readFile(resolved);
}

export async function deleteCloudArchive(storagePath: string) {
  const resolved = path.resolve(STORAGE_ROOT, storagePath);
  const rootResolved = path.resolve(STORAGE_ROOT);
  if (!resolved.startsWith(rootResolved + path.sep)) {
    return;
  }
  try {
    await fs.unlink(resolved);
  } catch {
    // ignore missing files
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(2)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}
