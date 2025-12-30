import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

export async function GET(req: Request) {
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  }

  const url = new URL(req.url);
  const p = url.searchParams.get("path");
  if (!p) return NextResponse.json({ error: "path required" }, { status: 400 });

  const root = process.cwd();
  const abs = path.resolve(root, p);

  if (!abs.startsWith(root)) return NextResponse.json({ error: "Invalid path" }, { status: 400 });
  if (!fs.existsSync(abs)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const stat = fs.statSync(abs);
  if (!stat.isFile()) return NextResponse.json({ error: "Not a file" }, { status: 400 });

  // 너무 큰 파일 제한(원하면 늘려도 돼요)
  if (stat.size > 300_000) {
    return NextResponse.json({ error: "File too large" }, { status: 400 });
  }

  const text = fs.readFileSync(abs, "utf8");
  return NextResponse.json({ ok: true, path: p, text, size: stat.size, mtimeMs: stat.mtimeMs });
}
