import crypto from "crypto";
import fs from "fs/promises";
import path from "path";

const STORAGE_ROOT = path.join(process.cwd(), "storage", "saves");

function getSupabaseStorageConfig() {
  const url = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  const bucket = process.env.SUPABASE_STORAGE_BUCKET || "cloud-saves";
  if (!url || !key) return null;
  return { url, key, bucket };
}

function encodeStoragePath(storagePath: string): string {
  return storagePath
    .split("/")
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

export async function saveCloudArchive(params: {
  userId: string;
  gameId: string;
  originalName: string;
  buffer: Buffer;
}) {
  const safeBase = params.originalName.replace(/[^a-zA-Z0-9._-]/g, "_");
  const stamp = Date.now();
  const fileName = `${stamp}-${safeBase || "save.zip"}`;
  const relativePath = `${params.userId}/${params.gameId}/${fileName}`;

  const checksum = crypto
    .createHash("sha256")
    .update(params.buffer)
    .digest("hex");

  const supabase = getSupabaseStorageConfig();
  if (supabase) {
    const objectUrl = `${supabase.url}/storage/v1/object/${encodeURIComponent(
      supabase.bucket
    )}/${encodeStoragePath(relativePath)}`;

    const res = await fetch(objectUrl, {
      method: "POST",
      headers: {
        apikey: supabase.key,
        Authorization: `Bearer ${supabase.key}`,
        "Content-Type": "application/octet-stream",
        "x-upsert": "true",
      },
      body: new Uint8Array(params.buffer),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => res.statusText);
      throw new Error(`Supabase Storage upload failed (${res.status}): ${detail}`);
    }

    return {
      fileName: safeBase || "save.zip",
      storagePath: relativePath,
      sizeBytes: params.buffer.length,
      checksum,
    };
  }

  const dir = path.join(STORAGE_ROOT, params.userId, params.gameId);
  await fs.mkdir(dir, { recursive: true });

  const fullPath = path.join(dir, fileName);
  await fs.writeFile(fullPath, params.buffer);

  return {
    fileName: safeBase || "save.zip",
    storagePath: path.relative(STORAGE_ROOT, fullPath),
    sizeBytes: params.buffer.length,
    checksum,
  };
}

export async function readCloudArchive(storagePath: string): Promise<Buffer> {
  const supabase = getSupabaseStorageConfig();
  if (supabase) {
    const normalized = storagePath.replace(/\\/g, "/");
    const objectUrl = `${supabase.url}/storage/v1/object/${encodeURIComponent(
      supabase.bucket
    )}/${encodeStoragePath(normalized)}`;

    const res = await fetch(objectUrl, {
      method: "GET",
      headers: {
        apikey: supabase.key,
        Authorization: `Bearer ${supabase.key}`,
      },
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => res.statusText);
      throw new Error(`Supabase Storage download failed (${res.status}): ${detail}`);
    }

    const arrayBuffer = await res.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  const resolved = path.resolve(STORAGE_ROOT, storagePath);
  const rootResolved = path.resolve(STORAGE_ROOT);
  if (!resolved.startsWith(rootResolved + path.sep)) {
    throw new Error("Invalid save path");
  }
  return fs.readFile(resolved);
}

export async function deleteCloudArchive(storagePath: string) {
  const supabase = getSupabaseStorageConfig();
  if (supabase) {
    const normalized = storagePath.replace(/\\/g, "/");
    const objectUrl = `${supabase.url}/storage/v1/object/${encodeURIComponent(
      supabase.bucket
    )}/${encodeStoragePath(normalized)}`;

    await fetch(objectUrl, {
      method: "DELETE",
      headers: {
        apikey: supabase.key,
        Authorization: `Bearer ${supabase.key}`,
      },
    }).catch(() => {
      // ignore missing remote files
    });
    return;
  }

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
