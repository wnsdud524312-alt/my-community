// app/events/page.tsx
"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

type Status = "ongoing" | "completed";
type EventRow = {
  id: number;
  title: string;
  status: Status;
  created_at: string;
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

export default function EventsPage() {
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<EventRow[]>([]);
  const [page, setPage] = useState(1);

  const [ongoingCount, setOngoingCount] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);

  const total = ongoingCount + completedCount;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  async function fetchCountsDirect(): Promise<{ oc: number; cc: number }> {
    const { count: oc, error: ocErr } = await supabase
      .from("events")
      .select("id", { head: true, count: "exact" })
      .eq("status", "ongoing");

    const { count: cc, error: ccErr } = await supabase
      .from("events")
      .select("id", { head: true, count: "exact" })
      .eq("status", "completed");

    if (ocErr || ccErr) {
      // 목록이 안 보이는 상황에서 “조용히 0” 되면 더 헷갈려서 콘솔로 남김
      console.error("events count fetch error:", ocErr ?? ccErr);
    }

    return { oc: oc ?? 0, cc: cc ?? 0 };
  }

  const fetchPage = async (p: number) => {
    setLoading(true);

    try {
      // ✅ 핵심: state 업데이트를 기다리지 말고 로컬 변수로 계산
      const { oc, cc } = await fetchCountsDirect();
      setOngoingCount(oc);
      setCompletedCount(cc);

      const globalOffset = (p - 1) * PAGE_SIZE;
      let list: EventRow[] = [];

      // 1) 진행중 먼저
      if (globalOffset < oc) {
        const start = globalOffset;
        const end = Math.min(oc - 1, globalOffset + (PAGE_SIZE - 1));

        const { data, error } = await supabase
          .from("events")
          .select("id,title,status,created_at")
          .eq("status", "ongoing")
          .order("created_at", { ascending: false })
          .range(start, end);

        if (error) throw error;
        list = (data ?? []) as any;

        // 남는 칸은 완료로 채움
        if (list.length < PAGE_SIZE) {
          const need = PAGE_SIZE - list.length;
          const { data: d2, error: e2 } = await supabase
            .from("events")
            .select("id,title,status,created_at")
            .eq("status", "completed")
            .order("created_at", { ascending: false })
            .range(0, need - 1);

          if (e2) throw e2;
          list = [...list, ...((d2 ?? []) as any)];
        }
      } else {
        // 2) 진행중 다 지난 페이지면 완료만
        const off2 = globalOffset - oc;
        const start = off2;
        const end = off2 + (PAGE_SIZE - 1);

        const { data, error } = await supabase
          .from("events")
          .select("id,title,status,created_at")
          .eq("status", "completed")
          .order("created_at", { ascending: false })
          .range(start, end);

        if (error) throw error;
        list = (data ?? []) as any;
      }

      setRows(list);
    } catch (e) {
      console.error("events fetch page error:", e);
      setRows([]);
      setOngoingCount(0);
      setCompletedCount(0);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // 첫 로드
    fetchPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetchPage(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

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
          <div className="text-xs text-neutral-500">이벤트</div>
          <h1 className="mt-2 text-2xl font-semibold">이벤트 목록</h1>
          <div className="mt-1 text-sm text-neutral-600">
            진행중 {ongoingCount}개 / 진행완료 {completedCount}개 / 신청은 오른쪽 신청글 목록에서 신청글 작성을 통해 신청 부탁 드립니다
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/event-posts"
            className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
          >
            신청글 목록
          </Link>
        </div>
      </div>

      <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
        {loading ? (
          <div className="text-sm text-neutral-600">불러오는 중…</div>
        ) : rows.length === 0 ? (
          <div className="text-sm text-neutral-600">이벤트가 없어요.</div>
        ) : (
          <div className="divide-y">
            {rows.map((e) => (
              <Link
                key={e.id}
                href={`/events/${e.id}`}
                className="block py-4 hover:bg-neutral-50 rounded-xl px-2"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-neutral-900 truncate">{e.title}</div>
                    <div className="mt-1 text-xs text-neutral-500">
                      <span
                        className={`rounded-full border px-2 py-0.5 ${
                          e.status === "ongoing"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                            : "border-neutral-200 bg-neutral-50 text-neutral-700"
                        }`}
                      >
                        {e.status === "ongoing" ? "진행중" : "진행완료"}
                      </span>
                      <span className="mx-2">·</span>
                      <span>{formatDate(e.created_at)}</span>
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
          <div className="text-sm text-neutral-600">
            {page} / {pageCount}
          </div>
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
