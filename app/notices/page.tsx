// app/notices/page.tsx
"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import Adminpager from "@/components/Adminpager";

const COMMUNITY_GROUP_KEY = "notices";
const NOTICE_SLUG = "notices";
const PAGE_SIZE = 20;

type Noticeboard = {
  id: number;
  slug: string;
  name: string;
  group_key: string;
  is_active: boolean;
  sort_order: number;
};

type PostRow = {
  id: number;
  noticeboard_id: number;
  title: string;
  created_at: string;
  author_id: string | null;
  is_removed_by_admin: boolean;
  is_hidden_by_reports: boolean;

  is_pinned: boolean;
  pinned_at: string | null;
};

type ProfileRow = {
  id: string;
  nickname_full: string | null;
};

function formatDate(iso: string | null) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

async function getAccessToken() {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

function uniqById(list: PostRow[]) {
  const m = new Map<number, PostRow>();
  for (const p of list) {
    if (!m.has(p.id)) m.set(p.id, p);
  }
  return Array.from(m.values());
}

function clampPage(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

export default function NoticesPage() {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [board, setBoard] = useState<Noticeboard | null>(null);

  // ✅ 상단 고정 영역용 (여긴 페이징 적용 안 함)
  const [pinnedPosts, setPinnedPosts] = useState<PostRow[]>([]);
  // ✅ 아래 목록용(등록순) — 페이징 적용 대상
  const [listPosts, setListPosts] = useState<PostRow[]>([]);

  const [authorMap, setAuthorMap] = useState<Record<string, string>>({});

  const [q, setQ] = useState("");
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);

  const pageCount = useMemo(() => Math.max(1, Math.ceil(totalCount / PAGE_SIZE)), [totalCount]);

  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    setPage(1);
  }, [q, board?.id]);

  useEffect(() => {
    setPage((p) => clampPage(p, 1, pageCount));
  }, [pageCount]);

  // ✅ 공지사항 게시판 로드 + 운영자 여부 로드
  useEffect(() => {
    let mounted = true;

    const run = async () => {
      setLoading(true);
      setErrorMsg(null);

      const { data: b, error: bErr } = await supabase
        .from("noticeboard")
        .select("id,slug,name,group_key,is_active,sort_order")
        .eq("group_key", COMMUNITY_GROUP_KEY)
        .eq("slug", NOTICE_SLUG)
        .eq("is_active", true)
        .maybeSingle();

      if (!mounted) return;

      if (bErr || !b) {
        setBoard(null);
        setPinnedPosts([]);
        setListPosts([]);
        setAuthorMap({});
        setTotalCount(0);
        setErrorMsg("공지사항 게시판을 찾지 못했어요.");
        setLoading(false);
        return;
      }

      setBoard(b as any);

      // 운영자 여부 체크
      try {
        const token = await getAccessToken();
        if (token) {
          const res = await fetch("/api/admin/whoami", {
            method: "GET",
            headers: { Authorization: `Bearer ${token}` },
          });
          setIsAdmin(res.ok);
        } else {
          setIsAdmin(false);
        }
      } catch {
        setIsAdmin(false);
      }

      setLoading(false);
    };

    run();
    return () => {
      mounted = false;
    };
  }, []);

  // ✅ 데이터 로드 (핵심: 상단은 pinned만, 목록은 전체를 created_at 순 + 페이징!)
  useEffect(() => {
    let mounted = true;

    const load = async () => {
      if (!board?.id) return;

      setLoading(true);
      setErrorMsg(null);

      const keyword = q.trim();
      let authorIds: string[] = [];

      if (keyword) {
        const { data: profs, error: profErr } = await supabase.from("profiles").select("id").ilike("nickname_full", `%${keyword}%`).limit(300);
        if (!profErr && profs) authorIds = (profs as any[]).map((r) => r.id).filter(Boolean);
      }

      const applySearch = (query: any) => {
        if (!keyword) return query;
        if (authorIds.length > 0) return query.or(`title.ilike.%${keyword}%,author_id.in.(${authorIds.join(",")})`);
        return query.ilike("title", `%${keyword}%`);
      };

      const safePage = clampPage(page, 1, pageCount);
      const from = (safePage - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      // 1) ✅ 상단 고정용: is_pinned=true만 (그대로)
      let pinnedQuery = supabase
        .from("posts")
        .select("id,noticeboard_id,title,created_at,author_id,is_removed_by_admin,is_hidden_by_reports,is_pinned,pinned_at")
        .eq("noticeboard_id", Number(board.id))
        .eq("is_removed_by_admin", false)
        .eq("is_hidden_by_reports", false)
        .eq("is_pinned", true)
        .order("pinned_at", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(20);

      pinnedQuery = applySearch(pinnedQuery);

      // 2) ✅ 아래 목록용: 전체(고정 포함) + 등록순 + 페이징
      let listQuery = supabase
        .from("posts")
        .select("id,noticeboard_id,title,created_at,author_id,is_removed_by_admin,is_hidden_by_reports,is_pinned,pinned_at", { count: "exact" })
        .eq("noticeboard_id", Number(board.id))
        .eq("is_removed_by_admin", false)
        .eq("is_hidden_by_reports", false)
        .order("created_at", { ascending: false });

      listQuery = applySearch(listQuery);
      listQuery = listQuery.range(from, to);

      const [{ data: pinnedData, error: pinnedErr }, { data: listData, error: listErr, count: listCount }] =
        await Promise.all([pinnedQuery, listQuery]);

      if (!mounted) return;

      if (pinnedErr || listErr) {
        console.error("notices fetch error:", pinnedErr ?? listErr);
        setPinnedPosts([]);
        setListPosts([]);
        setAuthorMap({});
        setTotalCount(0);
        setErrorMsg("공지사항을 불러오지 못했어요.");
        setLoading(false);
        return;
      }

      const pinnedList = uniqById(((pinnedData ?? []) as PostRow[]).filter(Boolean));
      const list = (listData ?? []) as PostRow[];

      setPinnedPosts(pinnedList);
      setListPosts(list);

      const nextTotal = listCount ?? 0;
      setTotalCount(nextTotal);

      const nextPageCount = Math.max(1, Math.ceil(nextTotal / PAGE_SIZE));
      if (safePage > nextPageCount) setPage(nextPageCount);

      // 작성자 맵 (상단+목록 합쳐서)
      const combined = [...pinnedList, ...list];
      const ids = Array.from(new Set(combined.map((x) => x.author_id).filter(Boolean))) as string[];

      if (ids.length === 0) {
        setAuthorMap({});
        setLoading(false);
        return;
      }

      const { data: profRows } = await supabase.from("profiles").select("id,nickname_full").in("id", ids);
      if (!mounted) return;

      const m: Record<string, string> = {};
      for (const r of (profRows ?? []) as ProfileRow[]) {
        m[r.id] = (r.nickname_full ?? "알 수 없음").toString();
      }
      setAuthorMap(m);

      setLoading(false);
    };

    load();
    return () => {
      mounted = false;
    };
  }, [board?.id, q, page, pageCount]);

  if (loading && !board) {
    return (
      <main className="mx-auto w-full max-w-6xl px-4 py-8">
        <div className="text-sm text-neutral-500">불러오는 중…</div>
      </main>
    );
  }

  if (!board) {
    return (
      <main className="mx-auto w-full max-w-6xl px-4 py-8">
        <div className="text-sm text-red-600">{errorMsg ?? "공지사항 게시판을 찾지 못했어요."}</div>
        <Link href="/community" className="mt-3 inline-block text-sm underline">
          커뮤니티로
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8">
      <div className="mb-6 flex items-end justify-between gap-3">
        <div>
          <div className="text-2xl font-bold text-neutral-900">{board.name}</div>
          <div className="mt-1 text-sm text-neutral-600">/notices</div>
        </div>

        {isAdmin ? (
          <Link href="/notices/write" className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900 shadow-sm hover:bg-neutral-50">
            공지 작성
          </Link>
        ) : null}
      </div>

      {/* 검색 */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="제목/작성자(닉네임#코드) 검색" className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm" />
        <div className="mt-2 text-xs text-neutral-500">{loading ? "불러오는 중…" : `${totalCount}개`}</div>
      </div>

      {/* ✅ 상단 고정(이 영역은 건드리지 않음) */}
      {pinnedPosts.length > 0 ? (
        <div className="mt-4 rounded-2xl border border-neutral-200 bg-white shadow-sm overflow-hidden">
          <div className="border-b border-neutral-100 bg-neutral-50 px-4 py-3 text-xs font-semibold text-neutral-700">📌 상단 공지</div>

          <div className="divide-y divide-neutral-100">
            {pinnedPosts.map((p) => {
              const author = p.author_id ? authorMap[p.author_id] ?? "알 수 없음" : "알 수 없음";
              return (
                <Link key={p.id} href={`/notices/${p.id}`} className="grid grid-cols-12 gap-2 px-4 py-3 hover:bg-neutral-50">
                  <div className="col-span-1 text-xs text-neutral-700">📌</div>
                  <div className="col-span-7 text-sm font-medium text-neutral-900 truncate">{p.title}</div>
                  <div className="col-span-2 text-xs text-neutral-700 truncate">{author}</div>
                  <div className="col-span-2 text-xs text-neutral-700">{formatDate(p.created_at)}</div>
                </Link>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* ✅ 아래 목록: 등록순 + 페이징 */}
      <div className="mt-4 rounded-2xl border border-neutral-200 bg-white shadow-sm overflow-hidden">
        <div className="grid grid-cols-12 gap-2 border-b border-neutral-100 bg-neutral-50 px-4 py-3 text-xs text-neutral-600">
          <div className="col-span-1">고정</div>
          <div className="col-span-7">제목</div>
          <div className="col-span-2">작성자</div>
          <div className="col-span-2">등록일</div>
        </div>

        {loading ? (
          <div className="p-5 text-sm text-neutral-600">공지사항 불러오는 중…</div>
        ) : errorMsg ? (
          <div className="p-5 text-sm text-red-600">{errorMsg}</div>
        ) : listPosts.length === 0 ? (
          <div className="p-5 text-sm text-neutral-600">공지사항이 없어요.</div>
        ) : (
          <div className="divide-y divide-neutral-100">
            {listPosts.map((p) => {
              const author = p.author_id ? authorMap[p.author_id] ?? "알 수 없음" : "알 수 없음";
              return (
                <Link key={p.id} href={`/notices/${p.id}`} className="grid grid-cols-12 gap-2 px-4 py-3 hover:bg-neutral-50">
                  <div className="col-span-1 text-xs text-neutral-700">{p.is_pinned ? "📌" : ""}</div>
                  <div className="col-span-7 text-sm font-medium text-neutral-900 truncate">{p.title}</div>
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
    </main>
  );
}
