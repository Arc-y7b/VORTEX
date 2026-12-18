import { NextResponse } from "next/server";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { getSessionUser } from "@/lib/auth";
import { getClientContext } from "@/lib/request-context";

export interface BrowseEntry {
  name: string;
  fullPath: string;
  isDirectory: boolean;
  isExecutable: boolean;
  sizeBytes: number;
  ext: string;
}

const EXECUTABLE_EXTS = new Set([
  ".exe",
  ".appimage",
  ".sh",
  ".desktop",
  ".bat",
  ".cmd",
  ".bin",
  ".run",
  ".x86_64",
  ".app",
  ".lnk",
]);

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ctx = await getClientContext();
  if (ctx.isMobile) {
    return NextResponse.json(
      {
        error: "File browsing is disabled on mobile devices for safety.",
        code: "MOBILE_BLOCKED",
      },
      { status: 403 }
    );
  }

  if (!ctx.isLocalhost) {
    return NextResponse.json(
      {
        error:
          "Cannot browse the host server's files from another computer. Select your paired computer to browse its own folders.",
        code: "REMOTE_DEVICE_NEEDS_COMPANION",
      },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(req.url);
  const requestedDir = searchParams.get("dir");
  const showHidden = searchParams.get("hidden") === "true";

  const homeDir = os.homedir();
  const targetDir = path.resolve(
    requestedDir && requestedDir.trim().length > 0 ? requestedDir : homeDir
  );

  try {
    const stat = await fs.stat(targetDir);
    if (!stat.isDirectory()) {
      return NextResponse.json(
        { error: "Selected path is not a directory" },
        { status: 400 }
      );
    }

    const dirEntries = await fs.readdir(targetDir, { withFileTypes: true });
    const entries: BrowseEntry[] = [];

    for (const d of dirEntries) {
      if (!showHidden && d.name.startsWith(".")) continue;
      const fullPath = path.join(targetDir, d.name);
      try {
        const s = await fs.stat(fullPath);
        const isDirectory = s.isDirectory();
        const ext = path.extname(d.name).toLowerCase();
        const hasExecBit = !isDirectory && (s.mode & 0o111) !== 0;
        const isExecutable =
          !isDirectory && (hasExecBit || EXECUTABLE_EXTS.has(ext));

        entries.push({
          name: d.name,
          fullPath,
          isDirectory,
          isExecutable,
          sizeBytes: isDirectory ? 0 : s.size,
          ext,
        });
      } catch {
        // skip unreadable entries
      }
    }

    entries.sort((a, b) => {
      if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
      return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
    });

    const parentDir = path.dirname(targetDir);

    // Quick-jump places
    const quickPlaces: Array<{ label: string; path: string }> = [
      { label: "Home", path: homeDir },
    ];

    const optionalPlaces = [
      { label: "Desktop", path: path.join(homeDir, "Desktop") },
      { label: "Downloads", path: path.join(homeDir, "Downloads") },
      { label: "Games", path: path.join(homeDir, "Games") },
      { label: "Steam", path: path.join(homeDir, ".local/share/Steam/steamapps/common") },
      { label: "Applications", path: "/usr/share/applications" },
      { label: "Binaries (/usr/bin)", path: "/usr/bin" },
    ];

    for (const place of optionalPlaces) {
      try {
        const s = await fs.stat(place.path);
        if (s.isDirectory()) quickPlaces.push(place);
      } catch {
        // skip if folder doesn't exist
      }
    }

    return NextResponse.json({
      currentDir: targetDir,
      parentDir: parentDir !== targetDir ? parentDir : null,
      homeDir,
      quickPlaces,
      entries,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Cannot open directory";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
