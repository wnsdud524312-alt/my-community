"use client";

import { useEffect, useState } from "react";

async function getJson(url: string) {
  const res = await fetch(url, { cache: "no-store" });
  const text = await res.text().catch(() => "");
  // json 아니어도 에러 메시지 같이 보여주기 위해 text 먼저
  try {
    const j = JSON.parse(text);
    if (!res.ok) throw new Error(j?.error ?? `${res.status} ${res.statusText}`);
    return j;
  } catch {
    if (!res.ok) throw new Error(`${res.status} ${res.statusText} ${text}`.trim());
    // JSON이 아니면 그냥 문자열로 반환
    return text;
  }
}

async function getText(url: string) {
  const res = await fetch(url, { cache: "no-store" });
  const text = await res.text().catch(() => "");
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} ${text}`.trim());
  return text;
}

function download(filename: string, text: string) {
  const blob = new Blob([text], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function DevDiagnosticsFullDump() {
  const [status, setStatus] = useState("불러오는 중...");
  const [db, setDb] = useState<any>(null);
  const [bundleText, setBundleText] = useState<string>("");

  useEffect(() => {
    let alive = true;

    async function load() {
      setStatus("불러오는 중...");

      // 1) DB (실패해도 계속)
      try {
        const d = await getJson("/api/dev/db-snapshot");
        if (alive) setDb(d);
      } catch (e: any) {
        if (alive) setDb({ ok: false, error: e?.message ?? "db-snapshot failed" });
      }

      // 2) support-bundle (실패해도 계속)
      try {
        const t = await getText("/api/dev/support-bundle?as=text");
        if (alive) setBundleText(t);
      } catch (e: any) {
        if (alive) setBundleText(JSON.stringify({ ok: false, error: e?.message ?? "support-bundle failed" }, null, 2));
      }

      if (alive) setStatus("완료");
    }

    load();
    return () => {
      alive = false;
    };
  }, []);

  async function copyAll() {
    const payload = {
      generatedAt: new Date().toISOString(),
      supabase: db,
      // ✅ parse 절대 안 함 (문제 원인 제거)
      supportBundleJsonText: bundleText,
    };
    const text = `# FULL_PROJECT_DUMP\n\n\`\`\`json\n${JSON.stringify(payload, null, 2)}\n\`\`\`\n`;
    await navigator.clipboard.writeText(text);
    alert("전체 덤프가 복사됐어요. 그대로 채팅에 붙이세요.");
  }

  function downloadAll() {
    const payload = {
      generatedAt: new Date().toISOString(),
      supabase: db,
      supportBundleJsonText: bundleText,
    };
    download(
      `full-project-dump_${new Date().toISOString().replace(/[:.]/g, "-")}.json`,
      JSON.stringify(payload, null, 2)
    );
  }

  return (
    <div className="min-h-screen bg-neutral-50 p-6">
      <div className="mx-auto max-w-5xl space-y-4">
        <div className="rounded-xl border bg-white p-4">
          <div className="text-xl font-bold">Dev Diagnostics – Full Dump</div>
          <div className="text-sm text-neutral-600">
            이 페이지는 “전체 상황을 한번에 공유”하기 위한 덤프 화면이에요.
          </div>
          <div className="mt-2 text-sm">
            상태: <span className="font-medium">{status}</span>
          </div>

          <div className="mt-3 flex gap-2">
            <button onClick={copyAll} className="rounded-lg border bg-white px-4 py-2 text-sm hover:bg-neutral-100">
              전체 복사(ChatGPT용)
            </button>
            <button onClick={downloadAll} className="rounded-lg border bg-white px-4 py-2 text-sm hover:bg-neutral-100">
              전체 다운로드(JSON)
            </button>
          </div>
        </div>

        <div className="rounded-xl border bg-white p-4">
          <div className="font-semibold mb-2">Supabase DB Snapshot</div>
          <pre className="max-h-[55vh] overflow-auto rounded-lg bg-neutral-100 p-3 text-xs">
            {db ? JSON.stringify(db, null, 2) : "불러오는 중..."}
          </pre>
        </div>

        <div className="rounded-xl border bg-white p-4">
          <div className="font-semibold mb-2">Support Bundle (Project Tree + Important Code)</div>
          <pre className="max-h-[55vh] overflow-auto rounded-lg bg-neutral-100 p-3 text-xs">
            {bundleText || "불러오는 중..."}
          </pre>
        </div>
      </div>
    </div>
  );
}
