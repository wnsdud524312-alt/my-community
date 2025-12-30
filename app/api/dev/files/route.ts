import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const MAX_FILE_SIZE = 250_000; // 파일 1개당 제한
const MAX_FILES = 80;          // 한 번에 가져올 파일 수 제한

export async function POST(req: Request) {
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const paths: string[] = Array.isArray(body?.paths) ? body.paths : [];

  const root = process.cwd();
  const unique = Array.from(new Set(paths)).slice(0, MAX_FILES);

  const results: Array<{ path: string; ok: boolean; text?: string; error?: string; size?: number; mtimeMs?: number }> = [];

  for (const p of unique) {
    const abs = path.resolve(root, p);
    if (!abs.startsWith(root)) {
      results.push({ path: p, ok: false, error: "Invalid path" });
      continue;
    }
    if (!fs.existsSync(abs)) {
      results.push({ path: p, ok: false, error: "Not found" });
      continue;
    }
    const stat = fs.statSync(abs);
    if (!stat.isFile()) {
      results.push({ path: p, ok: false, error: "Not a file" });
      continue;
    }
    if (stat.size > MAX_FILE_SIZE) {
      results.push({ path: p, ok: false, error: "File too large", size: stat.size, mtimeMs: stat.mtimeMs });
      continue;
    }
    const text = fs.readFileSync(abs, "utf8");
    results.push({ path: p, ok: true, text, size: stat.size, mtimeMs: stat.mtimeMs });
  }

  return NextResponse.json({ ok: true, files: results });
}
