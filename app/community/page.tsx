// app/community/page.tsx
"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import Adminpager from "@/components/Adminpager";

const COMMUNITY_GROUP_KEY = "community";
const PAGE_SIZE = 20;

// ✅ 여기 내용을 수정하면, 커뮤니티 페이지 우측 상단 "안내" 박스에 표시돼요.
const COMMUNITY_NOTICE_TEXT = `📣게시판 이용 안내📣

🕹️ 게시판은 상황에 따라 추가,삭제 될 수 있음
🕹️ 게시글 또는 댓글은 내용에 따라 삭제 될 수 있음

📣닉네임 칭호 안내📣

💎 대표 운영자 🟨 총괄 운영자
⬜ 주요 운영자 🟫 특정 게시판 운영자
✔️ 방송인, 인플루언서, 유튜버 등
💜 후원자, 투자자 등
1️⃣ 첫 100명의 가입자 (운영자 계정 제외)`;

type Noticeboard = {
  id: number;
  slug: string;
  name: string;
  group_key: string;
  is_active: boolean;
  sort_order: number;
  created_at?: string | null;
};

type PostRow = {
  id: number;
  noticeboard_id: number | null;
  title: string;
  author_id: string | null;
  created_at: string;
};

type LikeRow = {
  post_id: number;
  created_at: string;
};

type CommentRow = {
  post_id: number;
  created_at: string;
};

type HotPost = {
  id: number;
  noticeboard_id: number | null;
  title: string;
  author_id: string | null;
  created_at: string;
  likes7: number;
  comments7: number;
  score: number;
};

function formatDate(iso?: string | null) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function toMs(iso?: string | null) {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

function uniq<T>(arr: T[]) {
  return Array.from(new Set(arr));
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function clampPage(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

export default function CommunityPage() {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [boards, setBoards] = useState<Noticeboard[]>([]);
  const [boardQ, setBoardQ] = useState("");
  const [popularBoards, setPopularBoards] = useState<{ board: Noticeboard; reason: "hot" | "new" | "old" }[]>([]);

  const [posts, setPosts] = useState<PostRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);

  const [q, setQ] = useState("");
  const [boardId, setBoardId] = useState<"all" | number>("all");
  const [page, setPage] = useState(1);

  const [authorMap, setAuthorMap] = useState<Record<string, string>>({});

  // ✅ 주간 인기글
  const [weeklyHotLoading, setWeeklyHotLoading] = useState(false);
  const [weeklyHotError, setWeeklyHotError] = useState<string | null>(null);
  const [weeklyHotPosts, setWeeklyHotPosts] = useState<HotPost[]>([]);
  const [weeklyHotAuthorMap, setWeeklyHotAuthorMap] = useState<Record<string, string>>({});

  const pageCount = useMemo(() => Math.max(1, Math.ceil(totalCount / PAGE_SIZE)), [totalCount]);

  // ✅ 검색/카테고리 바뀌면 1페이지로
  useEffect(() => {
    setPage(1);
  }, [q, boardId]);

  // ✅ totalCount 갱신되면 page 보정
  useEffect(() => {
    setPage((p) => clampPage(p, 1, pageCount));
  }, [pageCount]);

  useEffect(() => {
    let mounted = true;

    const run = async () => {
      setLoading(true);
      setErrorMsg(null);

      // 1) 커뮤니티 게시판들
      const { data: nb, error: nbErr } = await supabase
        .from("noticeboard")
        .select("id,slug,name,group_key,is_active,sort_order,created_at")
        .eq("group_key", COMMUNITY_GROUP_KEY)
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .order("id", { ascending: true });

      if (!mounted) return;

      if (nbErr) {
        setErrorMsg("커뮤니티 게시판을 불러오지 못했어요.");
        setBoards([]);
        setPosts([]);
        setTotalCount(0);
        setLoading(false);
        return;
      }

      const boardsRows = (nb ?? []) as Noticeboard[];
      setBoards(boardsRows);

      setLoading(false);
    };

    run();

    return () => {
      mounted = false;
    };
  }, []);

  // ✅ 주간 인기글(최근 7일) — (여긴 절대 건드리지 않음)
  useEffect(() => {
    let mounted = true;

    const run = async () => {
      setWeeklyHotLoading(true);
      setWeeklyHotError(null);

      try {
        if (boards.length === 0) {
          setWeeklyHotPosts([]);
          setWeeklyHotAuthorMap({});
          setWeeklyHotLoading(false);
          return;
        }

        const activeBoardIds = boards.map((b) => Number(b.id)).filter((n) => Number.isFinite(n));
        if (activeBoardIds.length === 0) {
          setWeeklyHotPosts([]);
          setWeeklyHotAuthorMap({});
          setWeeklyHotLoading(false);
          return;
        }

        const now = Date.now();
        const since7Iso = new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();

        const { data: recentPosts, error: rpErr } = await supabase
          .from("posts")
          .select("id,noticeboard_id,title,author_id,created_at")
          .in("noticeboard_id", activeBoardIds)
          .gte("created_at", since7Iso)
          .eq("is_removed_by_admin", false)
          .eq("is_hidden_by_reports", false)
          .order("created_at", { ascending: false })
          .limit(200);

        if (!mounted) return;

        if (rpErr) {
          setWeeklyHotPosts([]);
          setWeeklyHotAuthorMap({});
          setWeeklyHotError("주간 인기글을 불러오지 못했어요.");
          setWeeklyHotLoading(false);
          return;
        }

        const candidates = (recentPosts ?? []) as Pick<PostRow, "id" | "noticeboard_id" | "title" | "author_id" | "created_at">[];
        if (candidates.length === 0) {
          setWeeklyHotPosts([]);
          setWeeklyHotAuthorMap({});
          setWeeklyHotLoading(false);
          return;
        }

        const postIds = uniq(
  candidates.map((p) => Number(p.id)).filter((n) => Number.isFinite(n))
);


        const { data: likes, error: likeErr } = await supabase
          .from("post_likes")
          .select("post_id, created_at")
          .in("post_id", postIds)
          .gte("created_at", since7Iso);

        if (!mounted) return;

        if (likeErr) {
          setWeeklyHotPosts([]);
          setWeeklyHotAuthorMap({});
          setWeeklyHotError("주간 인기글(좋아요)을 불러오지 못했어요.");
          setWeeklyHotLoading(false);
          return;
        }

        const { data: comments, error: cErr } = await supabase
          .from("post_comments")
          .select("post_id, created_at")
          .in("post_id", postIds)
          .gte("created_at", since7Iso)
          .eq("is_removed_by_admin", false)
          .eq("is_hidden_by_reports", false);

        if (!mounted) return;

        if (cErr) {
          setWeeklyHotPosts([]);
          setWeeklyHotAuthorMap({});
          setWeeklyHotError("주간 인기글(댓글)을 불러오지 못했어요.");
          setWeeklyHotLoading(false);
          return;
        }

        const likeRows = (likes ?? []) as LikeRow[];
        const commentRows = (comments ?? []) as CommentRow[];

        const likes7Map: Record<number, number> = {};
        likeRows.forEach((r) => {
          const pid = Number(r.post_id);
          if (!Number.isFinite(pid)) return;
          likes7Map[pid] = (likes7Map[pid] ?? 0) + 1;
        });

        const comments7Map: Record<number, number> = {};
        commentRows.forEach((r) => {
          const pid = Number(r.post_id);
          if (!Number.isFinite(pid)) return;
          comments7Map[pid] = (comments7Map[pid] ?? 0) + 1;
        });

        const scored: HotPost[] = candidates.map((p) => {
          const pid = Number(p.id);
          const likes7 = likes7Map[pid] ?? 0;
          const comments7 = comments7Map[pid] ?? 0;

          const createdMs = Date.parse(p.created_at);
          const ageHoursRaw = Number.isFinite(createdMs) ? (now - createdMs) / (1000 * 60 * 60) : 168;
          const ageHours = clamp(ageHoursRaw, 1, 24 * 7);

          const total = likes7 + comments7;
          const velocity = (total / ageHours) * 10;
          const score = likes7 * 2 + comments7 * 3 + velocity;

          return {
            id: pid,
            noticeboard_id: p.noticeboard_id ?? null,
            title: p.title,
            author_id: p.author_id ?? null,
            created_at: p.created_at,
            likes7,
            comments7,
            score,
          };
        });

        scored.sort((a, b) => b.score - a.score || b.id - a.id);

        const top5 = scored.slice(0, 5);
        setWeeklyHotPosts(top5);

        const hotAuthorIds = uniq(top5.map((p) => p.author_id).filter(Boolean) as string[]);
        if (hotAuthorIds.length) {
          const { data: prof } = await supabase.from("profiles").select("id,nickname_full").in("id", hotAuthorIds);

          if (!mounted) return;

          const map: Record<string, string> = {};
          (prof ?? []).forEach((p: any) => {
            if (p?.id) map[p.id] = p.nickname_full ?? "알 수 없음";
          });
          setWeeklyHotAuthorMap(map);
        } else {
          setWeeklyHotAuthorMap({});
        }

        setWeeklyHotLoading(false);
      } catch (e) {
        if (!mounted) return;
        console.error(e);
        setWeeklyHotPosts([]);
        setWeeklyHotAuthorMap({});
        setWeeklyHotError("주간 인기글을 불러오지 못했어요.");
        setWeeklyHotLoading(false);
      }
    };

    run();

    return () => {
      mounted = false;
    };
  }, [boards]);

  // ✅ 인기/신규/오래된 게시판 추천
  useEffect(() => {
    let mounted = true;

    const run = async () => {
      if (boards.length === 0) {
        setPopularBoards([]);
        return;
      }

      const boardIds = boards.map((b) => Number(b.id)).filter((n) => Number.isFinite(n));
      const now = Date.now();
      const since7Iso = new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();
      const since30Iso = new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString();

      const { data: recentPosts } = await supabase
        .from("posts")
        .select("id,noticeboard_id,created_at")
        .in("noticeboard_id", boardIds)
        .gte("created_at", since7Iso)
        .eq("is_removed_by_admin", false)
        .eq("is_hidden_by_reports", false);

      if (!mounted) return;

      const postRows = (recentPosts ?? []) as { id: number; noticeboard_id: number | null; created_at: string }[];
      const postIds = postRows.map((p) => Number(p.id)).filter((n) => Number.isFinite(n));

      const { data: recentComments } = await supabase.from("post_comments").select("id,post_id,created_at").gte("created_at", since7Iso);

      if (!mounted) return;

      const commentRows = (recentComments ?? []) as { id: number; post_id: number | null; created_at: string }[];
      const commentPostIds = uniq(commentRows.map((c) => Number(c.post_id)).filter((n) => Number.isFinite(n)));
      const allPostIdsToMap = uniq([...postIds, ...commentPostIds]);

      const { data: postMetaForComments } = allPostIdsToMap.length
        ? await supabase.from("posts").select("id,noticeboard_id").in("id", allPostIdsToMap).eq("is_removed_by_admin", false).eq("is_hidden_by_reports", false)
        : { data: [] as any[] };

      if (!mounted) return;

      const postToBoard: Record<number, number> = {};
      (postMetaForComments ?? []).forEach((r: any) => {
        const pid = Number(r?.id);
        const bid = Number(r?.noticeboard_id);
        if (Number.isFinite(pid) && Number.isFinite(bid)) postToBoard[pid] = bid;
      });

      const activity: Record<number, number> = {};
      postRows.forEach((p) => {
        const bid = Number(p.noticeboard_id);
        if (!Number.isFinite(bid)) return;
        activity[bid] = (activity[bid] ?? 0) + 1;
      });
      commentRows.forEach((c) => {
        const pid = Number(c.post_id);
        const bid = postToBoard[pid];
        if (!Number.isFinite(bid)) return;
        activity[bid] = (activity[bid] ?? 0) + 1;
      });

      const hot = boards
        .map((b) => ({ b, score: activity[Number(b.id)] ?? 0 }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 3)
        .map((x) => ({ board: x.b, reason: "hot" as const }));

      const hotIds = new Set(hot.map((x) => Number(x.board.id)));
      const newer = boards
        .filter((b) => !hotIds.has(Number(b.id)))
        .map((b) => ({ b, ms: toMs(b.created_at) }))
        .filter((x) => x.ms !== null && (x.ms as number) >= Date.parse(since30Iso))
        .sort((a, b) => (b.ms as number) - (a.ms as number))
        .slice(0, 2)
        .map((x) => ({ board: x.b, reason: "new" as const }));

      const pickedIds = new Set([...hot.map((x) => Number(x.board.id)), ...newer.map((x) => Number(x.board.id))]);

      const oldSorted = boards
        .filter((b) => !pickedIds.has(Number(b.id)))
        .map((b) => ({ b, ms: toMs(b.created_at) }))
        .sort((a, b) => {
          const am = a.ms ?? Number.POSITIVE_INFINITY;
          const bm = b.ms ?? Number.POSITIVE_INFINITY;
          return am - bm;
        })
        .map((x) => ({ board: x.b, reason: "old" as const }));

      const targetCount = 5;
      const merged = [...hot, ...newer];
      const filled = [...merged, ...oldSorted].slice(0, targetCount);

      setPopularBoards(filled);
    };

    run();

    return () => {
      mounted = false;
    };
  }, [boards]);

  // ✅ 검색/필터 + 페이지 로드 (목록만 페이징 적용)
  useEffect(() => {
    let mounted = true;

    const loadPosts = async () => {
      setLoading(true);
      setErrorMsg(null);

      const activeBoardIds = boards.map((b) => Number(b.id)).filter((n) => Number.isFinite(n));
      if (activeBoardIds.length === 0) {
        setPosts([]);
        setTotalCount(0);
        setLoading(false);
        return;
      }

      const safePage = clampPage(page, 1, pageCount);
      const from = (safePage - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      const base = supabase
        .from("posts")
        .select("id,noticeboard_id,title,author_id,created_at", { count: "exact" })
        .in("noticeboard_id", activeBoardIds)
        .eq("is_removed_by_admin", false)
        .eq("is_hidden_by_reports", false)
        .order("created_at", { ascending: false });

      let query = base;

      if (boardId !== "all") query = query.eq("noticeboard_id", boardId);

      const qq = q.trim();
      if (qq) query = query.ilike("title", `%${qq}%`);

      query = query.range(from, to);

      const { data, error, count } = await query;

      if (!mounted) return;

      if (error) {
        console.error("community posts fetch error:", error);
        setErrorMsg("게시글을 불러오지 못했어요.");
        setPosts([]);
        setTotalCount(0);
        setLoading(false);
        return;
      }

      const rows = (data ?? []) as PostRow[];
      setPosts(rows);
      setTotalCount(count ?? 0);

      const nextPageCount = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
      if (safePage > nextPageCount) {
        setPage(nextPageCount);
      }

      const authorIds = uniq(rows.map((r) => r.author_id).filter(Boolean) as string[]);
      if (authorIds.length) {
        const { data: prof } = await supabase.from("profiles").select("id,nickname_full").in("id", authorIds);

        if (!mounted) return;

        const map: Record<string, string> = {};
        (prof ?? []).forEach((p: any) => {
          if (p?.id) map[p.id] = p.nickname_full ?? "알 수 없음";
        });
        setAuthorMap(map);
      } else {
        setAuthorMap({});
      }

      setLoading(false);
    };

    loadPosts();

    return () => {
      mounted = false;
    };
  }, [boards, q, boardId, page, pageCount]);

  const boardIdToName = useMemo(() => {
    const m: Record<number, string> = {};
    boards.forEach((b) => {
      m[Number(b.id)] = b.name;
    });
    return m;
  }, [boards]);

  const boardIdToSlug = useMemo(() => {
    const m: Record<number, string> = {};
    boards.forEach((b) => {
      m[Number(b.id)] = b.slug;
    });
    return m;
  }, [boards]);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8">
      <div className="mb-6">
        <div className="text-2xl font-bold text-neutral-900">커뮤니티</div>
        <div className="mt-1 text-sm text-neutral-600">게시판별 글을 모아 보여줘요.</div>
      </div>

      <section className="grid grid-cols-1 gap-6 md:grid-cols-12">
        {/* 왼쪽: 리스트 */}
        <div className="md:col-span-8 space-y-4">
          {/* ✅ 주간 인기글 (여기 그대로) */}
          <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-lg font-semibold">주간 인기글</div>
                <div className="mt-1 text-sm text-neutral-600">최근 7일 반응(댓글/좋아요) + 빠른 반응을 종합해요.</div>
              </div>
              <div className="text-xs text-neutral-500">{weeklyHotLoading ? "계산 중…" : "TOP 5"}</div>
            </div>

            {weeklyHotError ? (
              <div className="mt-4 text-sm text-red-600">{weeklyHotError}</div>
            ) : weeklyHotLoading ? (
              <div className="mt-4 text-sm text-neutral-600">불러오는 중…</div>
            ) : weeklyHotPosts.length === 0 ? (
              <div className="mt-4 text-sm text-neutral-600">이번 주 인기글이 없어요.</div>
            ) : (
              <div className="mt-4 divide-y divide-neutral-100 rounded-xl border border-neutral-100 overflow-hidden">
                {weeklyHotPosts.map((p, idx) => {
                  const bid = p.noticeboard_id ? Number(p.noticeboard_id) : NaN;
                  const boardName = Number.isFinite(bid) ? boardIdToName[bid] ?? `#${bid}` : "-";
                  const slug = Number.isFinite(bid) ? boardIdToSlug[bid] ?? null : null;
                  const href = slug ? `/community/${slug}/${p.id}` : "/community";

                  const author = p.author_id ? weeklyHotAuthorMap[p.author_id] ?? authorMap[p.author_id] ?? "알 수 없음" : "알 수 없음";

                  return (
                    <Link key={p.id} href={href} className="block px-4 py-3 hover:bg-neutral-50">
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5 w-8 shrink-0 text-center text-sm font-semibold text-neutral-900">{idx + 1}</div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <div className="truncate text-sm font-medium text-neutral-900">{p.title}</div>
                            <div className="shrink-0 rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] text-neutral-700">{boardName}</div>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-neutral-600">
                            <span className="truncate">{author}</span>
                            <span className="text-neutral-400">·</span>
                            <span>👍 {p.likes7}</span>
                            <span>💬 {p.comments7}</span>
                            <span className="text-neutral-400">·</span>
                            <span>{formatDate(p.created_at)}</span>
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          <div className="text-xs font-semibold text-neutral-900">🔥 {Math.round(p.score)}</div>
                          <div className="text-[11px] text-neutral-500">score</div>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          {/* 기존: 전체글 모아보기 + 검색 */}
          <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-[240px] flex-1">
                <div className="text-lg font-semibold">전체글 모아보기</div>
                <div className="mt-1 text-sm text-neutral-600">커뮤니티에 속한 게시판 글만 모아서 보여줘요.</div>
              </div>
            </div>

            <div className="mt-4 grid gap-2">
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="제목/작성자(닉네임#코드) 검색" className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm" />

              <div className="flex flex-wrap items-center gap-2">
                <div className="text-xs text-neutral-600">카테고리</div>
                <select
                  value={boardId === "all" ? "all" : String(boardId)}
                  onChange={(e) => {
                    const v = e.target.value;
                    setBoardId(v === "all" ? "all" : Number(v));
                  }}
                  className="rounded-md border border-neutral-200 px-3 py-2 text-sm"
                >
                  <option value="all">전체</option>
                  {boards.map((b) => (
                    <option key={b.id} value={String(b.id)}>
                      {b.name}
                    </option>
                  ))}
                </select>

                <div className="ml-auto text-xs text-neutral-500">{loading ? "불러오는 중…" : `${totalCount}개`}</div>
              </div>
            </div>
          </div>

          {/* 리스트 */}
          <div className="rounded-2xl border border-neutral-200 bg-white shadow-sm overflow-hidden">
            <div className="grid grid-cols-12 gap-2 border-b border-neutral-100 bg-neutral-50 px-4 py-3 text-xs text-neutral-600">
              <div className="col-span-3">게시판</div>
              <div className="col-span-5">제목</div>
              <div className="col-span-2">작성자</div>
              <div className="col-span-2">등록일</div>
            </div>

            {loading ? (
              <div className="p-5 text-sm text-neutral-600">불러오는 중…</div>
            ) : errorMsg ? (
              <div className="p-5 text-sm text-red-600">{errorMsg}</div>
            ) : posts.length === 0 ? (
              <div className="p-5 text-sm text-neutral-600">게시글이 없어요.</div>
            ) : (
              <div className="divide-y divide-neutral-100">
                {posts.map((p) => {
                  const catName = p.noticeboard_id ? boardIdToName[Number(p.noticeboard_id)] ?? `#${p.noticeboard_id}` : "-";
                  const author = p.author_id ? authorMap[p.author_id] ?? "알 수 없음" : "알 수 없음";
                  const boardSlug = boards.find((b) => Number(b.id) === Number(p.noticeboard_id))?.slug ?? null;

                  return (
                    <Link key={p.id} href={boardSlug ? `/community/${boardSlug}/${p.id}` : "/community"} className="grid grid-cols-12 gap-2 px-4 py-3 hover:bg-neutral-50">
                      <div className="col-span-3 text-xs text-neutral-700">{catName}</div>
                      <div className="col-span-5 text-sm font-medium text-neutral-900 truncate">{p.title}</div>
                      <div className="col-span-2 text-xs text-neutral-700 truncate">{author}</div>
                      <div className="col-span-2 text-xs text-neutral-700">{formatDate(p.created_at)}</div>
                    </Link>
                  );
                })}
              </div>
            )}

            {/* ✅ Adminpager */}
            <div className="border-t bg-white px-4 py-3">
              <Adminpager page={page} pageCount={pageCount} disabled={loading} onChange={(next) => setPage(next)} />
            </div>
          </div>
        </div>

        {/* 오른쪽: 안내/추천/게시판 리스트 */}
        <aside className="md:col-span-4">
          <div className="sticky top-6 space-y-4">
            {/* ✅ 안내 상자 */}
            <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
              <div className="text-lg font-semibold text-neutral-900">안내</div>
              <div className="mt-2 whitespace-pre-wrap text-sm text-neutral-700">{COMMUNITY_NOTICE_TEXT}</div>
              <div className="mt-3 text-xs text-neutral-400">* 안내 사항은 상황에 따라 변경 될 수 있습니다.</div>
            </div>

            {/* ✅ 인기 게시판 */}
            <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
              <div className="text-lg font-semibold text-neutral-900">인기 게시판</div>
              <div className="mt-1 text-sm text-neutral-600">hot(최근 7일 활동량) / new(최근 30일 생성) / old(오래된 순)</div>

              {popularBoards.length === 0 ? (
                <div className="mt-4 text-sm text-neutral-500">추천할 게시판이 없어요.</div>
              ) : (
                <ul className="mt-4 space-y-2">
                  {popularBoards.map((x) => (
                    <li key={x.board.id}>
                      <Link href={`/community/${x.board.slug}`} className="flex items-center justify-between rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm shadow-sm hover:bg-neutral-50">
                        <span className="font-medium text-neutral-900">{x.board.name}</span>
                        <span className="text-xs text-neutral-500">
                          {x.reason}
                          <span className="mx-1">·</span>/{x.board.slug}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* ✅ 모든 게시판 목록 */}
            <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
              <div className="text-lg font-semibold text-neutral-900">모든 게시판 목록</div>
              <div className="mt-1 text-sm text-neutral-600">검색해서 게시판을 빠르게 찾아요.</div>

              <input value={boardQ} onChange={(e) => setBoardQ(e.target.value)} placeholder="게시판 검색 (이름/slug)" className="mt-3 w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm" />

              {boards.length === 0 ? (
                <div className="mt-4 text-sm text-neutral-500">게시판이 없어요.</div>
              ) : (
                <ul className="mt-4 space-y-2">
                  {boards
                    .filter((b) => {
                      const q2 = boardQ.trim().toLowerCase();
                      if (!q2) return true;
                      return (b.name ?? "").toLowerCase().includes(q2) || (b.slug ?? "").toLowerCase().includes(q2);
                    })
                    .map((b) => (
                      <li key={b.id}>
                        <Link href={`/community/${b.slug}`} className="flex items-center justify-between rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm shadow-sm hover:bg-neutral-50">
                          <span className="font-medium text-neutral-900">{b.name}</span>
                          <span className="text-xs text-neutral-500">/{b.slug}</span>
                        </Link>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          </div>
        </aside>
      </section>
    </main>
  );
}
