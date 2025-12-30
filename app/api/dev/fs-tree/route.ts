import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const SKIP = ["node_modules", ".next", ".git", ".turbo"];

function walk(root: string, max = 2000) {
  const out: { path: string; type: "file" | "dir"; size?: number; mtimeMs?: number }[] = [];
  const stack = [root];

  while (stack.length && out.length < max) {
    const cur = stack.pop()!;
    let stat: fs.Stats;
    try {
      stat = fs.statSync(cur);
    } catch {
      continue;
    }

    const rel = path.relative(root, cur) || ".";
    const base = path.basename(cur);
    if (SKIP.includes(base)) continue;

    if (stat.isDirectory()) {
      out.push({ path: rel, type: "dir", mtimeMs: stat.mtimeMs });
      const items = fs.readdirSync(cur).map((n) => path.join(cur, n));
      for (const p of items) stack.push(p);
    } else {
      out.push({ path: rel, type: "file", size: stat.size, mtimeMs: stat.mtimeMs });
    }
  }

  return out.sort((a, b) => a.path.localeCompare(b.path));
}

export async function GET(req: Request) {
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  }

  const url = new URL(req.url);
  const scope = url.searchParams.get("scope") ?? "app"; // 기본 app 폴더만
  const root = process.cwd();
  const target = path.resolve(root, scope);

  if (!target.startsWith(root)) {
    return NextResponse.json({ error: "Invalid scope" }, { status: 400 });
  }

  // scope가 실제로 존재하는지
  if (!fs.existsSync(target)) {
    return NextResponse.json({ error: "Scope not found" }, { status: 404 });
  }

  const tree = walk(target);
  return NextResponse.json({ ok: true, scope, tree });
}
