// app/admin/data/page.tsx
"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type PopularPost = {
  post_id: number;
  title: string;
  board_id: number;
  board_name: string;
  board_slug: string;
  created_at: string;
  likes: number;
  comments: number;
  reports: number;
  score: number;
};

type BoardRank = {
  board_id: number;
  board_name: string;
  board_slug: string;
  posts: number;
  likes: number;
  comments: number;
  reports: number;
  score: number;
};

type AdsInRange = {
  id: number;
  kind: string;
  title: string;
  image_url: string | null;
  link_url: string | null;
  is_active: boolean;
  created_at: string;
};

type Summary = {
  range: { from: string; to: string };
  signups: number;
  posts: number;
  likes: number;
  comments: number;
  reports: number;
};

type AnalyticsResponse = {
  summary: Summary;
  popularPosts: PopularPost[];
  boardRanks: BoardRank[];
  topReportedBoards: BoardRank[];
  adsInRange: AdsInRange[];
  notes: string[];
};

function isoDate(d: Date) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export default function AdminDataPage() {
  // 기본: 최근 7일
  const [from, setFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return isoDate(d);
  });
  const [to, setTo] = useState(() => isoDate(new Date()));

  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [data, setData] = useState<AnalyticsResponse | null>(null);

  const canQuery = useMemo(() => {
    if (!from || !to) return false;
    const f = new Date(from);
    const t = new Date(to);
    return Number.isFinite(f.getTime()) && Number.isFinite(t.getTime()) && f <= t;
  }, [from, to]);

  async function load() {
    if (!canQuery) return;
    setLoading(true);
    setErr(null);

    try {
      const qs = new URLSearchParams({ from, to });
      const res = await fetch(`/api/admin/analytics?${qs.toString()}`, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error ?? "데이터 조회 실패");
      setData(json as AnalyticsResponse);
    } catch (e: any) {
      setErr(e?.message ?? "데이터 조회 실패");
      setData(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mx-auto max-w-6xl p-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">데이터 관리</h1>
          <div className="mt-1 text-sm text-neutral-600">기간을 지정해서 통계를 확인해요 (골드 전용)</div>
        </div>
        <Link href="/admin" className="text-sm text-neutral-700 hover:underline">
          ← 운영자 홈
        </Link>
      </div>

      <section className="mb-6 rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-neutral-600">시작일</span>
              <input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="rounded-md border border-neutral-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-neutral-600">종료일</span>
              <input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="rounded-md border border-neutral-300 px-3 py-2 text-sm"
              />
            </label>

            <button
              onClick={load}
              disabled={!canQuery || loading}
              className="rounded-md border border-neutral-300 bg-white px-4 py-2 text-sm hover:bg-neutral-50 disabled:opacity-60"
            >
              {loading ? "조회 중…" : "조회"}
            </button>
          </div>

          {!canQuery ? <div className="text-sm text-red-600">날짜 범위를 확인해 주세요.</div> : null}
        </div>

        {err ? <div className="mt-3 text-sm text-red-600">{err}</div> : null}
      </section>

      {!data ? null : (
        <div className="space-y-6">
          {/* 요약 */}
          <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold">요약</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-xl border p-3">
                <div className="text-xs text-neutral-500">기간</div>
                <div className="mt-1 text-sm font-medium">
                  {data.summary.range.from} ~ {data.summary.range.to}
                </div>
              </div>
              <div className="rounded-xl border p-3">
                <div className="text-xs text-neutral-500">가입</div>
                <div className="mt-1 text-sm font-medium">{data.summary.signups}</div>
              </div>
              <div className="rounded-xl border p-3">
                <div className="text-xs text-neutral-500">게시글</div>
                <div className="mt-1 text-sm font-medium">{data.summary.posts}</div>
              </div>
              <div className="rounded-xl border p-3">
                <div className="text-xs text-neutral-500">좋아요</div>
                <div className="mt-1 text-sm font-medium">{data.summary.likes}</div>
              </div>
              <div className="rounded-xl border p-3">
                <div className="text-xs text-neutral-500">댓글</div>
                <div className="mt-1 text-sm font-medium">{data.summary.comments}</div>
              </div>
              <div className="rounded-xl border p-3">
                <div className="text-xs text-neutral-500">신고</div>
                <div className="mt-1 text-sm font-medium">{data.summary.reports}</div>
              </div>
            </div>

            {data.notes?.length ? (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                <div className="font-medium">참고</div>
                <ul className="mt-2 list-disc pl-5">
                  {data.notes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          {/* 인기글 */}
          <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold">인기글 TOP 20</h2>
            <div className="mt-2 text-xs text-neutral-500">
              점수 = 좋아요×3 + 댓글×2 + 신고×1 (덤프에 조회수 컬럼이 없어 조회수는 제외했어요)
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="min-w-[760px] w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b bg-neutral-50 text-left">
                    <th className="p-2">#</th>
                    <th className="p-2">게시판</th>
                    <th className="p-2">제목</th>
                    <th className="p-2">좋아요</th>
                    <th className="p-2">댓글</th>
                    <th className="p-2">신고</th>
                    <th className="p-2">점수</th>
                    <th className="p-2">작성일</th>
                  </tr>
                </thead>
                <tbody>
                  {data.popularPosts.map((p, idx) => (
                    <tr key={p.post_id} className="border-b">
                      <td className="p-2">{idx + 1}</td>
                      <td className="p-2">{p.board_name}</td>
                      <td className="p-2">
                        <Link className="hover:underline" href={`/community/${p.board_slug}/${p.post_id}`}>
                          {p.title}
                        </Link>
                      </td>
                      <td className="p-2">{p.likes}</td>
                      <td className="p-2">{p.comments}</td>
                      <td className="p-2">{p.reports}</td>
                      <td className="p-2 font-medium">{p.score}</td>
                      <td className="p-2">{new Date(p.created_at).toLocaleString("ko-KR")}</td>
                    </tr>
                  ))}
                  {!data.popularPosts.length ? (
                    <tr>
                      <td className="p-3 text-neutral-500" colSpan={8}>
                        데이터가 없어요.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </section>

          {/* 게시판 순위 */}
          <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold">게시판 순위 (전체)</h2>
            <div className="mt-2 text-xs text-neutral-500">
              점수 = 게시글×1 + 좋아요×3 + 댓글×2 + 신고×1
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="min-w-[760px] w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b bg-neutral-50 text-left">
                    <th className="p-2">순위</th>
                    <th className="p-2">게시판</th>
                    <th className="p-2">게시글</th>
                    <th className="p-2">좋아요</th>
                    <th className="p-2">댓글</th>
                    <th className="p-2">신고</th>
                    <th className="p-2">점수</th>
                  </tr>
                </thead>
                <tbody>
                  {data.boardRanks.map((b, idx) => (
                    <tr key={b.board_id} className="border-b">
                      <td className="p-2">{idx + 1}</td>
                      <td className="p-2">{b.board_name}</td>
                      <td className="p-2">{b.posts}</td>
                      <td className="p-2">{b.likes}</td>
                      <td className="p-2">{b.comments}</td>
                      <td className="p-2">{b.reports}</td>
                      <td className="p-2 font-medium">{b.score}</td>
                    </tr>
                  ))}
                  {!data.boardRanks.length ? (
                    <tr>
                      <td className="p-3 text-neutral-500" colSpan={7}>
                        데이터가 없어요.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </section>

          {/* 신고 많은 게시판 */}
          <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold">신고 많은 게시판 TOP 10</h2>
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-[640px] w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b bg-neutral-50 text-left">
                    <th className="p-2">순위</th>
                    <th className="p-2">게시판</th>
                    <th className="p-2">신고</th>
                    <th className="p-2">게시글</th>
                    <th className="p-2">댓글</th>
                  </tr>
                </thead>
                <tbody>
                  {data.topReportedBoards.map((b, idx) => (
                    <tr key={b.board_id} className="border-b">
                      <td className="p-2">{idx + 1}</td>
                      <td className="p-2">{b.board_name}</td>
                      <td className="p-2 font-medium">{b.reports}</td>
                      <td className="p-2">{b.posts}</td>
                      <td className="p-2">{b.comments}</td>
                    </tr>
                  ))}
                  {!data.topReportedBoards.length ? (
                    <tr>
                      <td className="p-3 text-neutral-500" colSpan={5}>
                        데이터가 없어요.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </section>

          {/* 배너/광고 */}
          <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold">기간 내 등록/수정된 광고(배너)</h2>
            <div className="mt-2 text-xs text-neutral-500">
              덤프 기준 `site_ads`에는 클릭 집계 컬럼/테이블이 없어서 “링크 진입 수”는 아직 계산할 수 없어요.
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data.adsInRange.map((a) => (
                <div key={a.id} className="rounded-xl border p-3">
                  <div className="text-xs text-neutral-500">{a.kind}</div>
                  <div className="mt-1 font-medium">{a.title}</div>
                  <div className="mt-2 text-xs text-neutral-600">
                    활성: {a.is_active ? "ON" : "OFF"}
                    <br />
                    생성: {new Date(a.created_at).toLocaleString("ko-KR")}
                  </div>
                  {a.link_url ? (
                    <div className="mt-2 text-xs">
                      <a className="text-blue-700 hover:underline" href={a.link_url} target="_blank" rel="noreferrer">
                        링크
                      </a>
                    </div>
                  ) : null}
                </div>
              ))}
              {!data.adsInRange.length ? (
                <div className="text-sm text-neutral-500">데이터가 없어요.</div>
              ) : null}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
