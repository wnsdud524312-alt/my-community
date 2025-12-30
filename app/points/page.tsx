// app/points/page.tsx
"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

type TxRow = {
  id: number;
  user_id: string;
  amount: number;
  action: string;
  ref_post_id: number | null;
  ref_comment_id: number | null;
  ref_like_id: number | null;
  from_user_id: string | null;
  created_at: string;
};

type PointsRow = {
  balance: number | null;
};

type ProfileRow = {
  id: string;
  nickname_full: string | null;
};

const PAGE_SIZE = 50;

function actionLabel(action: string) {
  switch (action) {
    case "post_create":
      return "글 작성";
    case "comment_create":
      return "댓글 작성";
    case "like_received":
      return "좋아요 받음";
    case "admin_grant":
      return "운영자 지급";
    case "admin_deduct":
      return "운영자 회수";
    case "point_shop_apply":
      return "포인트 상점 신청";
    case "shop_refund_reject":
      return "포인트 상점 거절 환불";
    case "shop_refund_cancel":
      return "포인트 상점 취소 환불";
    default:
      return action;
  }
}

function refText(t: TxRow) {
  if (t.ref_post_id) return `게시글 #${t.ref_post_id}`;
  if (t.ref_comment_id) return `댓글 #${t.ref_comment_id}`;
  if (t.ref_like_id) return `좋아요 #${t.ref_like_id}`;
  return "-";
}

export default function PointsPage() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [myUserId, setMyUserId] = useState<string | null>(null);

  const [balance, setBalance] = useState<number>(0);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [txs, setTxs] = useState<TxRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);

  const [profilesMap, setProfilesMap] = useState<Record<string, string>>({});

  useEffect(() => {
    let mounted = true;

    const init = async () => {
      const { data } = await supabase.auth.getSession();
      if (!mounted) return;

      const uid = data.session?.user?.id ?? null;
      setIsLoggedIn(!!uid);
      setMyUserId(uid);
      setCheckingAuth(false);

      const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
        if (!mounted) return;
        const uid2 = session?.user?.id ?? null;
        setIsLoggedIn(!!uid2);
        setMyUserId(uid2);
        setPage(1);
      });

      return () => sub.subscription.unsubscribe();
    };

    let cleanup: undefined | (() => void);
    init().then((fn) => (cleanup = fn));

    return () => {
      mounted = false;
      cleanup?.();
    };
  }, []);

  useEffect(() => {
    if (!myUserId) {
      setBalance(0);
      return;
    }

    let mounted = true;

    (async () => {
      const { data, error } = await supabase
        .from("user_points")
        .select("balance")
        .eq("user_id", myUserId)
        .maybeSingle<PointsRow>();

      if (!mounted) return;

      if (error) {
        console.error("user_points fetch error:", error);
        setBalance(0);
        return;
      }

      const b = Number((data as any)?.balance ?? 0);
      setBalance(Number.isFinite(b) ? b : 0);
    })();

    return () => {
      mounted = false;
    };
  }, [myUserId]);

  useEffect(() => {
    if (!myUserId) {
      setTxs([]);
      setTotalCount(0);
      setProfilesMap({});
      setLoading(false);
      return;
    }

    let mounted = true;

    const fetchPage = async () => {
      setLoading(true);
      setErrorMsg(null);

      try {
        const from = (page - 1) * PAGE_SIZE;
        const to = from + PAGE_SIZE - 1;

        const { data, error, count } = await supabase
          .from("point_transactions")
          .select(
            "id,user_id,amount,action,ref_post_id,ref_comment_id,ref_like_id,from_user_id,created_at",
            { count: "exact" }
          )
          .eq("user_id", myUserId)
          .order("id", { ascending: false })
          .range(from, to);

        if (!mounted) return;

        if (error) {
          console.error("point_transactions fetch error:", error);
          setErrorMsg("포인트 내역을 불러오지 못했어요.");
          setTxs([]);
          setTotalCount(0);
          setProfilesMap({});
          setLoading(false);
          return;
        }

        const list = (data ?? []) as TxRow[];
        setTxs(list);
        setTotalCount(count ?? 0);

        const ids = Array.from(new Set(list.map((t) => t.from_user_id).filter((v): v is string => !!v)));
        if (ids.length > 0) {
          const { data: profs, error: profErr } = await supabase
            .from("profiles")
            .select("id, nickname_full")
            .in("id", ids);

          if (!mounted) return;

          if (!profErr && profs) {
            const m: Record<string, string> = {};
            (profs as ProfileRow[]).forEach((r) => {
              m[r.id] = r.nickname_full ?? "크리에이터#(알수없음)";
            });
            setProfilesMap(m);
          } else {
            setProfilesMap({});
          }
        } else {
          setProfilesMap({});
        }

        setLoading(false);
      } catch {
        if (!mounted) return;
        setErrorMsg("포인트 내역을 불러오지 못했어요.");
        setLoading(false);
      }
    };

    fetchPage();

    return () => {
      mounted = false;
    };
  }, [myUserId, page]);

  const totalPages = useMemo(() => Math.max(1, Math.ceil(totalCount / PAGE_SIZE)), [totalCount]);

  const pageNumbers = useMemo(() => {
    const max = 7;
    if (totalPages <= max) return Array.from({ length: totalPages }, (_, i) => i + 1);

    const nums: (number | "…")[] = [];
    const left = Math.max(1, page - 2);
    const right = Math.min(totalPages, page + 2);

    nums.push(1);
    if (left > 2) nums.push("…");
    for (let i = left; i <= right; i++) if (i !== 1 && i !== totalPages) nums.push(i);
    if (right < totalPages - 1) nums.push("…");
    nums.push(totalPages);

    const out: (number | "…")[] = [];
    for (const n of nums) if (out.length === 0 || out[out.length - 1] !== n) out.push(n);
    return out;
  }, [page, totalPages]);

  if (!checkingAuth && !isLoggedIn) {
    return (
      <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
        <div className="text-lg font-semibold">포인트</div>
        <div className="mt-2 text-sm text-neutral-600">로그인 후 포인트 내역을 확인할 수 있어요.</div>
        <Link
          href="/login"
          className="mt-4 inline-block rounded-md bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-800"
        >
          로그인
        </Link>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
      <div className="md:col-span-8 space-y-4">
        <div>
          <div className="text-lg font-semibold">포인트</div>
          <div className="mt-1 text-sm text-neutral-600">지급/회수 내역을 확인할 수 있어요</div>
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="text-sm text-neutral-600">현재 보유 포인트</div>
            <div className="text-2xl font-semibold text-neutral-900">{balance}P</div>
          </div>
          <div className="mt-2 text-xs text-neutral-500">
            포인트는 글/댓글/좋아요 활동에 따라 지급되고, 삭제/취소 시 회수될 수 있어요.
          </div>
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-white shadow-sm overflow-hidden">
          <div className="grid grid-cols-12 gap-2 border-b border-neutral-100 bg-neutral-50 px-4 py-3 text-xs text-neutral-600">
            <div className="col-span-3">구분</div>
            <div className="col-span-3">대상</div>
            <div className="col-span-2">변동</div>
            <div className="col-span-2">발생자</div>
            <div className="col-span-2">일시</div>
          </div>

          {loading ? (
            <div className="p-5 text-sm text-neutral-600">포인트 내역 불러오는 중…</div>
          ) : errorMsg ? (
            <div className="p-5 text-sm text-red-600">{errorMsg}</div>
          ) : txs.length === 0 ? (
            <div className="p-5 text-sm text-neutral-600">포인트 내역이 없어요.</div>
          ) : (
            <div className="divide-y divide-neutral-100">
              {txs.map((t) => {
                const isPlus = t.amount > 0;
                const actor = t.from_user_id ? profilesMap[t.from_user_id] ?? "크리에이터#(알수없음)" : "-";

                return (
                  <div key={t.id} className="grid grid-cols-12 gap-2 px-4 py-3 text-sm">
                    <div className="col-span-3 truncate text-xs text-neutral-700">{actionLabel(t.action)}</div>
                    <div className="col-span-3 truncate text-xs text-neutral-700">{refText(t)}</div>
                    <div className={`col-span-2 text-xs font-semibold ${isPlus ? "text-emerald-700" : "text-red-600"}`}>
                      {isPlus ? `+${t.amount}P` : `${t.amount}P`}
                    </div>
                    <div className="col-span-2 truncate text-xs text-neutral-700">{actor}</div>
                    <div className="col-span-2 text-xs text-neutral-500">{new Date(t.created_at).toLocaleDateString("ko-KR")}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 pt-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50 disabled:opacity-50"
            >
              이전
            </button>

            {pageNumbers.map((n, idx) =>
              n === "…" ? (
                <span key={`dots-${idx}`} className="px-2 text-sm text-neutral-400">
                  …
                </span>
              ) : (
                <button
                  key={n}
                  type="button"
                  onClick={() => setPage(n)}
                  className={`rounded-md border px-3 py-2 text-sm ${
                    n === page ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-200 bg-white hover:bg-neutral-50"
                  }`}
                >
                  {n}
                </button>
              )
            )}

            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50 disabled:opacity-50"
            >
              다음
            </button>
          </div>
        )}
      </div>

      <aside className="md:col-span-4">
        <div className="sticky top-6 space-y-4">
          <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm">
            <div className="text-sm font-semibold">포인트 안내</div>
            <div className="mt-2 text-sm text-neutral-600 space-y-2">
              <div>• 글 작성: 3P (일일 최대 15P)</div>
              <div>• 댓글 작성: 1P (같은 글 1회, 일일 최대 10P)</div>
              <div>• 좋아요 받음: 1P (일일 최대 50P)</div>
              <div className="pt-2 text-xs text-neutral-500">글/댓글/좋아요를 삭제하거나 취소하면 지급된 포인트가 회수될 수 있어요.</div>
            </div>
          </div>

          <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm">
            <div className="text-sm font-semibold">자주 묻는 질문</div>
            <div className="mt-2 text-sm text-neutral-600 space-y-2">
              <div>• 왜 포인트가 안 들어오나요?</div>
              <div className="text-xs text-neutral-500">
                일일 상한에 도달했거나(글/댓글/좋아요), 본인 글/본인 좋아요/중복 댓글 포인트 제한일 수 있어요.
              </div>

              {/* ✅ 추가: 포인트 상점 바로가기 */}
              <Link
                href="/points/shop"
                className="mt-3 inline-flex w-full items-center justify-center rounded-md bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-800"
              >
                포인트 상점 바로가기
              </Link>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
