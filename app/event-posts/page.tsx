// app/event-posts/page.tsx
"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

type EventRow = { id: number; title: string; status: "ongoing" | "completed" };

// RPC 반환 타입
type PublicPostRow = {
  id: number;
  event_id: number;
  created_at: string;
  title: string; // "신청글 입니다."
};

const PAGE_SIZE = 5;

function formatDate(v?: string | null) {
  if (!v) return "";
  try {
    return new Date(v).toLocaleDateString("ko-KR");
  } catch {
    return String(v);
  }
}

export default function EventPostsPage() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);

  const [eventsMap, setEventsMap] = useState<Record<number, string>>({});
  const [rows, setRows] = useState<PublicPostRow[]>([]);

  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);

  // (선택) 이벤트 필터
  const [filterEventId, setFilterEventId] = useState<number | null>(null);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  useEffect(() => {
    let mounted = true;
    (async () => {
      const { data } = await supabase.auth.getSession();
      const s = data.session;
      if (!mounted) return;
      setUserId(s?.user?.id ?? null);
      setCheckingAuth(false);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const load = async (p: number, evId: number | null) => {
    setLoading(true);
    try {
      // 이벤트 맵(카테고리명)
      const { data: evs, error: evErr } = await supabase
        .from("events")
        .select("id,title,status")
        .order("created_at", { ascending: false });

      if (evErr) throw evErr;

      const m: Record<number, string> = {};
      (evs ?? []).forEach((e: any) => (m[e.id] = e.title ?? `이벤트#${e.id}`));
      setEventsMap(m);

      // ✅ 카운트 (RPC)
      const { data: cnt, error: cntErr } = await supabase.rpc("count_event_posts_public", {
        p_event_id: evId,
      });
      if (cntErr) throw cntErr;
      setTotal(Number(cnt ?? 0));

      // ✅ 목록 (RPC)
      const offset = (p - 1) * PAGE_SIZE;
      const { data, error } = await supabase.rpc("list_event_posts_public", {
        p_limit: PAGE_SIZE,
        p_offset: offset,
        p_event_id: evId,
      });
      if (error) throw error;

      setRows(((data ?? []) as any) as PublicPostRow[]);
    } catch (e) {
      console.error("event-posts public list load error:", e);
      setRows([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  };

  // 필터 바뀌면 1페이지로
  useEffect(() => {
    if (checkingAuth) return;
    setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterEventId, checkingAuth]);

  useEffect(() => {
    if (checkingAuth) return;
    // ✅ 목록은 로그인 없이도 “보이게” 하고 싶으면 여기서 막지 마.
    // 다만 "상세는 authenticated + RLS"라서 로그인 안 하면 상세 들어가면 막힘.
    load(page, filterEventId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkingAuth, page, filterEventId]);

  const pager = useMemo(() => {
    const nextPage = (n: number) => Math.max(1, Math.min(pageCount, n));
    return {
      prev: () => setPage((v) => nextPage(v - 1)),
      next: () => setPage((v) => nextPage(v + 1)),
    };
  }, [pageCount]);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs text-neutral-500">이벤트 신청글</div>
          <h1 className="mt-2 text-2xl font-semibold">신청글 목록</h1>
          <div className="mt-1 text-sm text-neutral-600">제목/카테고리/작성일만 보여요</div>
        </div>

        <div className="flex gap-2">
          <Link
            href="/events"
            className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
          >
            이벤트 목록
          </Link>
          <Link
            href="/event-posts/write"
            className="rounded-md bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-800"
          >
            신청글 작성
          </Link>
        </div>
      </div>

      {/* 필터 */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm space-y-3">
        <div className="text-sm font-semibold">이벤트 필터</div>
        <select
          value={filterEventId ?? ""}
          onChange={(e) => setFilterEventId(Number(e.target.value) || null)}
          className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm"
        >
          <option value="">전체 이벤트</option>
          {Object.entries(eventsMap).map(([id, title]) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>

        {!userId && !checkingAuth ? (
          <div className="text-xs text-neutral-500">
            로그인하지 않아도 목록은 볼 수 있어요. 다만 상세는 로그인 + 권한이 필요해요.
            <span className="ml-2">
              <Link href="/login" className="underline">
                로그인
              </Link>
            </span>
          </div>
        ) : null}
      </section>

      {/* 목록 */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="text-sm text-neutral-600">총 {total}개</div>
          <div className="text-sm text-neutral-600">
            {page} / {pageCount}
          </div>
        </div>

        {loading ? (
          <div className="mt-4 text-sm text-neutral-600">불러오는 중…</div>
        ) : rows.length === 0 ? (
          <div className="mt-4 text-sm text-neutral-600">신청글이 없어요.</div>
        ) : (
          <div className="mt-4 divide-y">
            {rows.map((r) => (
              <Link key={r.id} href={`/event-posts/${r.id}`} className="block py-4 hover:bg-neutral-50 rounded-xl px-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-neutral-900 truncate">{r.title}</div>
                    <div className="mt-1 text-xs text-neutral-500">
                      <span className="font-medium text-neutral-700">
                        {eventsMap[r.event_id] ?? `이벤트#${r.event_id}`}
                      </span>
                      <span className="mx-2">·</span>
                      <span>{formatDate(r.created_at)}</span>
                    </div>
                  </div>
                  <div className="text-sm text-neutral-600">보기 →</div>
                </div>
              </Link>
            ))}
          </div>
        )}

        <div className="mt-4 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={pager.prev}
            disabled={page <= 1}
            className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50 disabled:opacity-50"
          >
            이전
          </button>
          <button
            type="button"
            onClick={pager.next}
            disabled={page >= pageCount}
            className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50 disabled:opacity-50"
          >
            다음
          </button>
        </div>
      </section>
    </main>
  );
}
