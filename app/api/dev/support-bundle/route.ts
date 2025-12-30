import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

/**
 * ⚠️ 개발 전용
 * - 모든 텍스트 파일 본문 포함
 * - 비밀값은 자동 마스킹
 * - 바이너리는 원문 대신 sha256 해시만 기록
 */

const SKIP_DIRS = new Set(["node_modules", ".next", ".git", ".turbo"]);
const MAX_TREE = 200_000;

type TreeItem = {
  path: string;
  type: "file" | "dir";
  size?: number;
  mtimeMs?: number;
};

type FileDump =
  | {
      ok: true;
      kind: "text";
      text: string;
      size: number;
      mtimeMs: number;
      redacted: boolean;
    }
  | {
      ok: true;
      kind: "binary";
      size: number;
      mtimeMs: number;
      sha256: string;
    }
  | {
      ok: false;
      error: string;
      size?: number;
      mtimeMs?: number;
    };

type Replacer = string | ((substring: string, ...args: any[]) => string);

function norm(p: string) {
  return p.replace(/\\/g, "/");
}

/* ---------------- filesystem scan ---------------- */

function walkAll(rootAbs: string): TreeItem[] {
  const tree: TreeItem[] = [];
  const stack = [rootAbs];

  while (stack.length && tree.length < MAX_TREE) {
    const cur = stack.pop()!;
    let stat: fs.Stats;

    try {
      stat = fs.statSync(cur);
    } catch {
      continue;
    }

    const base = path.basename(cur);
    const rel = norm(path.relative(rootAbs, cur) || ".");

    if (stat.isDirectory()) {
      if (rel !== "." && SKIP_DIRS.has(base)) continue;

      tree.push({ path: rel, type: "dir", mtimeMs: stat.mtimeMs });

      try {
        const items = fs.readdirSync(cur).map((n) => path.join(cur, n));
        for (const p of items) stack.push(p);
      } catch {
        continue;
      }
    } else {
      tree.push({
        path: rel,
        type: "file",
        size: stat.size,
        mtimeMs: stat.mtimeMs,
      });
    }
  }

  tree.sort((a, b) => a.path.localeCompare(b.path));
  return tree;
}

function looksBinaryByExt(p: string) {
  const ext = path.extname(p).toLowerCase();
  return [
    ".png", ".jpg", ".jpeg", ".webp", ".gif", ".ico",
    ".mp4", ".mov", ".avi", ".mkv", ".mp3", ".wav",
    ".zip", ".7z", ".rar", ".gz", ".tar", ".pdf",
    ".exe", ".dll", ".so", ".dylib",
    ".ttf", ".otf", ".woff", ".woff2",
  ].includes(ext);
}

/* ---------------- secret redaction ---------------- */

function redactSecrets(text: string, filePath: string) {
  let changed = false;
  let out = text;

  // .env 형태
  if (filePath.includes(".env")) {
    out = out.replace(/^([A-Z0-9_]+)=(.*)$/gm, (_m: string, k: string) => {
      changed = true;
      return `${k}=[REDACTED]`;
    });
  }

  const patterns: Array<[RegExp, Replacer]> = [
    [
      /(service_role|SERVICE_ROLE|SUPABASE_SERVICE_ROLE_KEY)\s*[:=]\s*["'`]?([A-Za-z0-9\-_.]{20,})["'`]?/g,
      (_m: string, k: string) => {
        changed = true;
        return `${k}=[REDACTED]`;
      },
    ],
    [
      /(anon|ANON|SUPABASE_ANON_KEY)\s*[:=]\s*["'`]?([A-Za-z0-9\-_.]{20,})["'`]?/g,
      (_m: string, k: string) => {
        changed = true;
        return `${k}=[REDACTED]`;
      },
    ],
    [
      /(password|PASS|secret|SECRET|token|TOKEN|api[_-]?key|API[_-]?KEY)\s*[:=]\s*["'`]?([^"'`\n]{6,})["'`]?/g,
      (_m: string, k: string) => {
        changed = true;
        return `${k}=[REDACTED]`;
      },
    ],
    [
      /eyJ[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+/g,
      (_m: string) => {
        changed = true;
        return "[REDACTED_JWT]";
      },
    ],
  ];

  for (const [re, repl] of patterns) {
    out = out.replace(re, repl as any);
  }

  return { text: out, redacted: changed };
}

/* ---------------- utils ---------------- */

function sha256File(abs: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(abs);
    stream.on("data", (d) => hash.update(d));
    stream.on("end", () => resolve(hash.digest("hex")));
    stream.on("error", reject);
  });
}

/* ---------------- API handler ---------------- */

export async function GET(req: Request) {
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  }

  const url = new URL(req.url);
  const as = (url.searchParams.get("as") ?? "download").toLowerCase();

  const rootAbs = process.cwd();

  // DB snapshot
  const { data: dbSnapshot, error: dbErr } =
    await supabaseAdmin.rpc("dev_db_snapshot_v5");

  const db = dbErr
    ? { ok: false, error: dbErr.message }
    : { ok: true, snapshot: dbSnapshot };

  // Files
  const tree = walkAll(rootAbs);
  const files: Record<string, FileDump> = {};

  for (const item of tree) {
    if (item.type !== "file") continue;

    const rel = item.path;
    const abs = path.resolve(rootAbs, rel);

    try {
      const stat = fs.statSync(abs);

      if (looksBinaryByExt(rel)) {
        const hash = await sha256File(abs);
        files[rel] = {
          ok: true,
          kind: "binary",
          size: stat.size,
          mtimeMs: stat.mtimeMs,
          sha256: hash,
        };
      } else {
        const raw = fs.readFileSync(abs, "utf8");
        const redacted = redactSecrets(raw, rel);
        files[rel] = {
          ok: true,
          kind: "text",
          text: redacted.text,
          size: stat.size,
          mtimeMs: stat.mtimeMs,
          redacted: redacted.redacted,
        };
      }
    } catch (e: any) {
      files[rel] = {
        ok: false,
        error: e?.message ?? "read failed",
        size: item.size,
        mtimeMs: item.mtimeMs,
      };
    }
  }

  let pkg: any = null;
  try {
    pkg = JSON.parse(
      fs.readFileSync(path.resolve(rootAbs, "package.json"), "utf8")
    );
  } catch {}

  const bundle = {
    meta: {
      generatedAt: new Date().toISOString(),
      nodeEnv: process.env.NODE_ENV,
      note:
        "All text files included. Secrets redacted. Binary files recorded by sha256 only.",
    },
    db,
    project: {
      tree,
      packageJson: pkg,
      files,
    },
  };

  const text = JSON.stringify(bundle, null, 2);

  if (as === "text") {
    return new NextResponse(text, {
      headers: { "content-type": "application/json; charset=utf-8" },
    });
  }

  return new NextResponse(text, {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="support-bundle.full.json"`,
    },
  });
}
