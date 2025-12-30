"use client";

import { useEffect, useMemo, useState } from "react";
import Adminpager from "@/components/Adminpager";

type AdminRole = {
  role: "gold" | "silver" | "bronze";
  noticeboard_id: number | null;
  // ✅ 멀티(하위호환)
  noticeboard_ids?: number[] | null;
};

type Kind = "all" | "post" | "comment" | "report";

type Row = {
  kind: "post" | "comment";
  id: number;
  created_at: string;
  author_id: string;
  author_nickname_full: string;
  noticeboard_id: number | null;
  board: { slug: string; name: string } | null;

  // post only
  title: string | null;

  // comment only
  post_id?: number | null;
  parent_post_title?: string | null;

  snippet: string;
  is_removed_by_admin: boolean;

  // ✅ 신고 관련
  report_count?: number;
  is_hidden_by_reports?: boolean;
};

type ReportItem = {
  id: number;
  reporter_user_id: string;
  reporter_nickname_full: string;
  reason: string;
  created_at: string;
};

function uniqPositiveNums(arr: unknown): number[] {
  const raw = Array.isArray(arr) ? arr : [];
  const nums = raw.map((x) => Number(x)).filter((n) => Number.isFinite(n) && n > 0);
  return Array.from(new Set(nums));
}

export default function AdminContentPage() {
  const [admin, setAdmin] = useState<AdminRole | null>(null);
  const [loadingAdmin, setLoadingAdmin] = useState(true);

  const [kind, setKind] = useState<Kind>("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);

  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);

  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  // detail modal
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailKind, setDetailKind] = useState<"post" | "comment">("post");
  const [detailId, setDetailId] = useState<number | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [detailReason, setDetailReason] = useState("");
  const [removing, setRemoving] = useState(false);
  const [clearing, setClearing] = useState(false);

  // ✅ (추가) 오버뷰를 연 row 저장 (board.slug, post_id 등 활용)
  const [detailRow, setDetailRow] = useState<Row | null>(null);

  useEffect(() => {
    const run = async () => {
      try {
        const res = await fetch("/api/admin/me", { cache: "no-store" });
        const json = await res.json();
        setAdmin(json.admin ?? null);
      } catch {
        setAdmin(null);
      } finally {
        setLoadingAdmin(false);
      }
    };
    run();
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  // ✅ bronze 게시판 목록(멀티/단일 하위호환)
  const bronzeBoards = useMemo(() => {
    if (!admin || admin.role !== "bronze") return [];
    const multi = uniqPositiveNums(admin.noticeboard_ids);
    if (multi.length > 0) return multi;
    const single = admin.noticeboard_id;
    const n = single == null ? NaN : Number(single);
    return Number.isFinite(n) && n > 0 ? [n] : [];
  }, [admin]);

  const bronzeHint = useMemo(() => {
    if (!admin || admin.role !== "bronze") return null;
    if (bronzeBoards.length === 0) return "브론즈인데 noticeboard_ids/noticeboard_id가 비어 있어요. admin_roles 설정 확인 필요해요.";
    return `브론즈 권한이에요. 게시판 ID ${bronzeBoards.join(", ")} 범위에서만 삭제/신고처리 가능해요.`;
  }, [admin, bronzeBoards]);

  const fetchList = async (pageOverride?: number) => {
    const p = pageOverride ?? page;

    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("kind", kind);
      params.set("page", String(p));
      params.set("pageSize", "20");
      if (q.trim()) params.set("q", q.trim());

      const res = await fetch(`/api/admin/content/search?${params.toString()}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error ?? "검색 실패");

      setRows(json.rows ?? []);
    } catch (e: any) {
      setToast({ type: "err", msg: e?.message ?? "오류가 발생했어요." });
      setRows([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!admin) return;

    const t = setTimeout(() => {
      if (page !== 1) {
        setPage(1); // page effect가 fetchList 호출
        return;
      }
      fetchList(1);
    }, 300);

    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, kind, admin]);

  // ✅ 페이지 바뀌면 목록 다시 불러오기 (페이징 기능 핵심)
  useEffect(() => {
    if (!admin) return;
    fetchList(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, admin]);

  const onSearch = async () => {
    setPage(1);
    await fetchList(1);
  };

  const openDetail = async (k: "post" | "comment", id: number) => {
    setDetailOpen(true);
    setDetailKind(k);
    setDetailId(id);
    setDetail(null);
    setDetailReason("");

    // ✅ (추가) 현재 클릭한 row 저장
    setDetailRow(rows.find((r) => r.kind === k && r.id === id) ?? null);

    try {
      const params = new URLSearchParams({ kind: k, id: String(id) });
      const res = await fetch(`/api/admin/content/detail?${params.toString()}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error ?? "상세 불러오기 실패");
      setDetail(json.row ?? null);
    } catch (e: any) {
      setToast({ type: "err", msg: e?.message ?? "상세 조회 실패" });
      setDetail(null);
    }
  };

  const removeNow = async () => {
    if (!detailId) return;
    setRemoving(true);
    try {
      const res = await fetch("/api/admin/content/remove", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          kind: detailKind,
          id: detailId,
          reason: detailReason.trim() ? detailReason.trim() : undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error ?? `삭제 실패 (HTTP ${res.status})`);

      setToast({ type: "ok", msg: "삭제 처리 완료(소프트 삭제 + 로그 기록)" });
      setDetailOpen(false);
      await fetchList(page);
    } catch (e: any) {
      setToast({ type: "err", msg: e?.message ?? "삭제 실패" });
    } finally {
      setRemoving(false);
    }
  };

  const clearReportHide = async () => {
    if (!detailId) return;
    setClearing(true);
    try {
      const res = await fetch("/api/reports/clear", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          kind: detailKind,
          id: detailId,
          note: "관리자 검토 후 신고 해제",
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error ?? `신고 해제 실패 (HTTP ${res.status})`);

      setToast({ type: "ok", msg: "신고 숨김 해제 완료" });
      // 상세/리스트 갱신
      await openDetail(detailKind, detailId);
      await fetchList(page);
    } catch (e: any) {
      setToast({ type: "err", msg: e?.message ?? "신고 해제 실패" });
    } finally {
      setClearing(false);
    }
  };

  if (loadingAdmin) return <div className="text-sm text-neutral-600">불러오는 중…</div>;
  if (!admin) return <div className="rounded-xl border bg-white p-4">권한이 없어요.</div>;

  const roleBadge =
    admin.role === "gold"
      ? "bg-yellow-100 border-yellow-300 text-yellow-900"
      : admin.role === "silver"
      ? "bg-neutral-100 border-neutral-300 text-neutral-800"
      : "bg-amber-100 border-amber-300 text-amber-900";

  const reports: ReportItem[] = (detail?.reports ?? []) as any[];

  const PAGE_SIZE = 20;
  const canNext = rows.length === PAGE_SIZE;

  // ✅ (복원) 오버뷰/모달에서 공용으로 쓸 public url 만들기
  const makePublicHrefFromRow = (r: Row): string | null => {
    const slug = r.board?.slug ?? null;
    if (!slug) return null;

    const toPostUrl = (postId: number) => (slug === "jobs" ? `/boards/jobs/${postId}` : `/community/${slug}/${postId}`);

    if (r.kind === "post") return toPostUrl(r.id);

    const pid = Number(r.post_id);
    if (!Number.isFinite(pid) || pid <= 0) return null;
    return toPostUrl(pid);
  };

  // ✅ (유지) 모달 상단 “상세 페이지 열기” 링크
  const publicHref = (() => {
    const slug = detailRow?.board?.slug ?? null;
    if (!slug) return null;

    const toPostUrl = (postId: number) => (slug === "jobs" ? `/boards/jobs/${postId}` : `/community/${slug}/${postId}`);

    if (detailKind === "post") {
      if (!detailId) return null;
      return toPostUrl(detailId);
    }

    const pid = Number(detail?.post_id ?? detailRow?.post_id);
    if (!Number.isFinite(pid) || pid <= 0) return null;
    return toPostUrl(pid);
  })();

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xl font-semibold">콘텐츠 관리</div>
          <div className="mt-1 text-sm text-neutral-600">
            게시글/댓글을 검색하고, 클릭해서 내용 확인 후 삭제/신고 검토를 할 수 있어요.
          </div>
        </div>
        <div className={`shrink-0 rounded-full border px-3 py-1 text-xs ${roleBadge}`}>
          {admin.role.toUpperCase()}
          {/* ✅ bronze 멀티 표시 */}
          {admin.role === "bronze" && bronzeBoards.length > 0 ? ` · board ${bronzeBoards.join(", ")}` : ""}
        </div>
      </div>

      {bronzeHint && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{bronzeHint}</div>
      )}

      {/* Search bar */}
      <div className="rounded-2xl border bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setKind("all");
              setPage(1);
            }}
            className={`rounded-full border px-3 py-1 text-sm ${
              kind === "all"
                ? "bg-neutral-900 text-white border-neutral-900"
                : "bg-white border-neutral-200 hover:bg-neutral-50"
            }`}
          >
            전체
          </button>
          <button
            type="button"
            onClick={() => {
              setKind("post");
              setPage(1);
            }}
            className={`rounded-full border px-3 py-1 text-sm ${
              kind === "post"
                ? "bg-neutral-900 text-white border-neutral-900"
                : "bg-white border-neutral-200 hover:bg-neutral-50"
            }`}
          >
            게시글
          </button>
          <button
            type="button"
            onClick={() => {
              setKind("comment");
              setPage(1);
            }}
            className={`rounded-full border px-3 py-1 text-sm ${
              kind === "comment"
                ? "bg-neutral-900 text-white border-neutral-900"
                : "bg-white border-neutral-200 hover:bg-neutral-50"
            }`}
          >
            댓글
          </button>
          <button
            type="button"
            onClick={() => {
              setKind("report");
              setPage(1);
            }}
            className={`rounded-full border px-3 py-1 text-sm ${
              kind === "report"
                ? "bg-neutral-900 text-white border-neutral-900"
                : "bg-white border-neutral-200 hover:bg-neutral-50"
            }`}
          >
            신고
          </button>

          <div className="ml-auto flex w-full items-center gap-2 sm:w-auto">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && onSearch()}
              placeholder="검색: 제목/내용/댓글, 닉네임, 코드(#태그), uuid, id"
              className="w-full min-w-[260px] rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-400"
            />
            <button
              type="button"
              onClick={onSearch}
              disabled={loading}
              className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-60"
            >
              {loading ? "검색중…" : "검색"}
            </button>
          </div>
        </div>

        <div className="mt-2 text-xs text-neutral-500">
          팁) “신고” 탭은 신고 누적으로 <b>임시숨김 처리된 콘텐츠</b>를 모아서 보여줘요.
        </div>
      </div>

      {/* List */}
      <div className="rounded-2xl border bg-white overflow-hidden">
        <div className="border-b bg-neutral-50 px-4 py-3 text-sm font-semibold">검색 결과</div>

        {loading ? (
          <div className="px-4 py-10 text-center text-sm text-neutral-500">불러오는 중…</div>
        ) : rows.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm text-neutral-500">결과가 없어요.</div>
        ) : (
          <div className="divide-y">
            {rows.map((r) => {
              const href = makePublicHrefFromRow(r);
              const reportCount = Number(r.report_count ?? 0);

              return (
                <button
                  key={`${r.kind}-${r.id}`}
                  onClick={() => openDetail(r.kind, r.id)}
                  className="w-full text-left px-4 py-3 hover:bg-neutral-50"
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded-full border px-2 py-[2px] text-xs text-neutral-700">
                      {r.kind === "post" ? "게시글" : "댓글"}
                    </span>

                    {/* ✅ 게시판 표시 강화 (name + id) */}
                    {r.board?.name ? (
                      <span className="rounded-full bg-neutral-100 px-2 py-[2px] text-xs text-neutral-700">
                        {r.board.name}
                        {r.noticeboard_id != null ? ` (#${r.noticeboard_id})` : ""}
                      </span>
                    ) : (
                      <span className="rounded-full bg-neutral-100 px-2 py-[2px] text-xs text-neutral-500">
                        게시판 정보 없음
                        {r.noticeboard_id != null ? ` (#${r.noticeboard_id})` : ""}
                      </span>
                    )}

                    {r.is_removed_by_admin && (
                      <span className="rounded-full bg-red-100 px-2 py-[2px] text-xs text-red-700">삭제됨</span>
                    )}

                    {!!r.is_hidden_by_reports && (
                      <span className="rounded-full bg-amber-100 px-2 py-[2px] text-xs text-amber-800">임시숨김</span>
                    )}

                    {/* ✅ 신고 뱃지: report_count가 서버에서 오면 그대로, 아니면 0 */}
                    {reportCount > 0 && (
                      <span className="rounded-full bg-indigo-100 px-2 py-[2px] text-xs text-indigo-800">
                        신고 {reportCount}
                      </span>
                    )}

                    {/* ✅ 오버뷰 “상세 페이지” 버튼 복원 (모달 말고 바로 열기) */}
                    {href && (
                      <a
                        href={href}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()} // ✅ 버튼 클릭 시 모달 안 열리게
                        className="ml-1 rounded-lg border border-neutral-200 bg-white px-2 py-1 text-xs hover:bg-neutral-50"
                        title="공개 상세 페이지를 새 탭으로 열어요"
                      >
                        상세 페이지
                      </a>
                    )}

                    <div className="ml-auto text-xs text-neutral-500">{new Date(r.created_at).toLocaleString("ko-KR")}</div>
                  </div>

                  <div className="mt-1 text-sm text-neutral-900">
                    {r.kind === "post" ? (
                      <span className="font-semibold">{r.title ?? "(제목 없음)"}</span>
                    ) : (
                      <span className="font-semibold">
                        댓글 (post #{r.post_id}) {r.parent_post_title ? `· ${r.parent_post_title}` : ""}
                      </span>
                    )}
                  </div>

                  <div className="mt-1 text-sm text-neutral-700 line-clamp-2">{r.snippet}</div>

                  <div className="mt-1 text-xs text-neutral-500">
                    작성자: <span className="text-neutral-700">{r.author_nickname_full}</span> ·{" "}
                    {r.kind === "post" ? "게시글ID" : "댓글ID"}: {r.id}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* ✅ pager */}
        <div className="border-t bg-white px-4 py-3">
          <Adminpager
            page={page}
            pageCount={undefined}
            canNext={canNext}
            disabled={loading}
            onChange={(nextPage) => setPage(nextPage)}
          />
        </div>
      </div>

      {/* toast */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-[9999] rounded-xl border px-4 py-3 text-sm shadow-lg ${
            toast.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* detail modal */}
      {detailOpen && (
        <div className="fixed inset-0 z-[9998] flex items-center justify-center p-4">
          <button
            aria-label="overlay"
            onClick={() => !removing && !clearing && setDetailOpen(false)}
            className="absolute inset-0 bg-black/30"
          />
          <div className="relative z-[9999] w-full max-w-3xl rounded-2xl border bg-white shadow-xl overflow-hidden">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <div className="font-semibold">
                {detailKind === "post" ? "게시글 상세" : "댓글 상세"} · ID {detailId}
              </div>

              <div className="flex items-center gap-2">
                {publicHref && (
                  <a
                    href={publicHref}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-sm hover:bg-neutral-50"
                  >
                    상세 페이지 열기
                  </a>
                )}

                <button
                  className="rounded-md px-2 py-1 text-sm text-neutral-600 hover:bg-neutral-50"
                  onClick={() => setDetailOpen(false)}
                  disabled={removing || clearing}
                >
                  닫기
                </button>
              </div>
            </div>

            <div className="p-4 space-y-4">
              {!detail ? (
                <div className="text-sm text-neutral-500">불러오는 중…</div>
              ) : (
                <>
                  {/* 본문 */}
                  {detailKind === "post" ? (
                    <div className="space-y-2">
                      <div className="text-lg font-semibold">{detail.title}</div>
                      <div className="text-xs text-neutral-500">
                        작성일: {new Date(detail.created_at).toLocaleString("ko-KR")} · 작성자: {detail.author_id}
                      </div>
                      <div className="rounded-lg border bg-neutral-50 p-3 text-sm whitespace-pre-wrap">
                        {String(detail.content ?? "")}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="text-sm font-semibold">post_id: {detail.post_id}</div>
                      <div className="text-xs text-neutral-500">
                        작성일: {new Date(detail.created_at).toLocaleString("ko-KR")} · 작성자: {detail.author_id}
                      </div>
                      <div className="rounded-lg border bg-neutral-50 p-3 text-sm whitespace-pre-wrap">
                        {String(detail.content ?? "")}
                      </div>
                    </div>
                  )}

                  {/* ✅ 신고 리스트 */}
                  <div className="rounded-xl border p-3">
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-semibold text-indigo-700">
                        신고 내역 {detail.report_count ?? (reports?.length ?? 0)}
                      </div>

                      {!!detail.is_hidden_by_reports && (
                        <button
                          onClick={clearReportHide}
                          disabled={clearing}
                          className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                          title="임시숨김 해제"
                        >
                          {clearing ? "해제중…" : "신고 해제"}
                        </button>
                      )}
                    </div>

                    {reports.length === 0 ? (
                      <div className="mt-2 text-sm text-neutral-500">신고 내역이 없어요.</div>
                    ) : (
                      <div className="mt-3 overflow-hidden rounded-lg border">
                        <div className="grid grid-cols-12 bg-neutral-50 px-3 py-2 text-xs font-semibold text-neutral-600">
                          <div className="col-span-3">신고자</div>
                          <div className="col-span-3">신고일</div>
                          <div className="col-span-6">사유</div>
                        </div>
                        <div className="divide-y">
                          {reports.map((r) => (
                            <div key={r.id} className="grid grid-cols-12 px-3 py-2 text-sm">
                              <div className="col-span-3 text-neutral-800">{r.reporter_nickname_full}</div>
                              <div className="col-span-3 text-neutral-500">
                                {new Date(r.created_at).toLocaleString("ko-KR")}
                              </div>
                              <div className="col-span-6 text-neutral-800 whitespace-pre-wrap">{r.reason}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="mt-2 text-xs text-neutral-500">
                      “신고 해제”는 임시숨김 플래그만 해제해요. (신고 데이터 자체는 감사용으로 남겨두는 게 좋아요)
                    </div>
                  </div>

                  {/* ✅ 관리자 삭제 */}
                  <div className="rounded-xl border p-3">
                    <div className="text-sm font-semibold text-red-700">관리자 삭제</div>
                    <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                      <input
                        value={detailReason}
                        onChange={(e) => setDetailReason(e.target.value)}
                        placeholder="사유(선택)"
                        className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-400"
                      />
                      <button
                        onClick={removeNow}
                        disabled={removing}
                        className="shrink-0 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                      >
                        {removing ? "처리중…" : "삭제 실행"}
                      </button>
                    </div>
                    <div className="mt-2 text-xs text-neutral-500">
                      삭제하면 소프트삭제 플래그/사유가 저장되고, 운영자 로그에 기록돼요.
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
