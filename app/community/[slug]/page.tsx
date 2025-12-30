// app/community/[slug]/page.tsx
"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import Adminpager from "@/components/Adminpager";

const COMMUNITY_GROUP_KEY = "community";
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

function clampPage(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

export default function CommunityBoardPage() {
  const params = useParams();
  const slug = String((params as any)?.slug ?? "");

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [board, setBoard] = useState<Noticeboard | null>(null);
  const [posts, setPosts] = useState<PostRow[]>([]);
  const [authorMap, setAuthorMap] = useState<Record<string, string>>({});

  const [q, setQ] = useState("");
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);

  const pageCount = useMemo(() => Math.max(1, Math.ceil(totalCount / PAGE_SIZE)), [totalCount]);

  useEffect(() => {
    setPage(1);
  }, [q, board?.id]);

  useEffect(() => {
    setPage((p) => clampPage(p, 1, pageCount));
  }, [pageCount]);

  useEffect(() => {
    let mounted = true;

    const run = async () => {
      if (!slug) return;

      setLoading(true);
      setErrorMsg(null);

      // 게시판 로드 (community 그룹만)
      const { data: b, error: bErr } = await supabase
        .from("noticeboard")
        .select("id,slug,name,group_key,is_active,sort_order")
        .eq("group_key", COMMUNITY_GROUP_KEY)
        .eq("slug", slug)
        .eq("is_active", true)
        .maybeSingle();

      if (!mounted) return;

      if (bErr || !b) {
        setBoard(null);
        setPosts([]);
        setAuthorMap({});
        setTotalCount(0);
        setErrorMsg("게시판을 찾지 못했어요.");
        setLoading(false);
        return;
      }

      setBoard(b as any);
      setLoading(false);
    };

    run();
    return () => {
      mounted = false;
    };
  }, [slug]);

  // ✅ 목록 로드 + 검색(제목/작성자) + 페이징
  useEffect(() => {
    let mounted = true;

    const loadPosts = async () => {
      if (!board?.id) return;

      setLoading(true);
      setErrorMsg(null);

      const keyword = q.trim();
      let authorIds: string[] = [];

      if (keyword) {
        const { data: profs, error: profErr } = await supabase.from("profiles").select("id").ilike("nickname_full", `%${keyword}%`).limit(300);
        if (!profErr && profs) authorIds = (profs as any[]).map((r) => r.id).filter(Boolean);
      }

      const safePage = clampPage(page, 1, pageCount);
      const from = (safePage - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      let query = supabase
        .from("posts")
        .select("id,noticeboard_id,title,created_at,author_id,is_removed_by_admin,is_hidden_by_reports", { count: "exact" })
        .eq("noticeboard_id", Number(board.id))
        .eq("is_removed_by_admin", false)
        .eq("is_hidden_by_reports", false)
        .order("created_at", { ascending: false });

      if (keyword) {
        if (authorIds.length > 0) query = query.or(`title.ilike.%${keyword}%,author_id.in.(${authorIds.join(",")})`);
        else query = query.ilike("title", `%${keyword}%`);
      }

      query = query.range(from, to);

      const { data, error, count } = await query;

      if (!mounted) return;

      if (error) {
        console.error("community board posts fetch error:", error);
        setPosts([]);
        setAuthorMap({});
        setTotalCount(0);
        setErrorMsg("게시글을 불러오지 못했어요.");
        setLoading(false);
        return;
      }

      const list = (data ?? []) as PostRow[];
      setPosts(list);
      setTotalCount(count ?? 0);

      const nextPageCount = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
      if (safePage > nextPageCount) setPage(nextPageCount);

      const ids = Array.from(new Set(list.map((x) => x.author_id).filter(Boolean))) as string[];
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

    loadPosts();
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
        <div className="text-sm text-red-600">{errorMsg ?? "게시판을 찾지 못했어요."}</div>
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
          <div className="mt-1 text-sm text-neutral-600">/{slug}</div>
        </div>

        <Link href={`/community/${slug}/write`} className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900 shadow-sm hover:bg-neutral-50">
          글쓰기
        </Link>
      </div>

      {/* 검색 */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="제목/작성자(닉네임#코드) 검색" className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm" />
        <div className="mt-2 text-xs text-neutral-500">{loading ? "불러오는 중…" : `${totalCount}개`}</div>
      </div>

      <div className="mt-4 rounded-2xl border border-neutral-200 bg-white shadow-sm overflow-hidden">
        {/* 헤더 */}
        <div className="grid grid-cols-12 gap-2 border-b border-neutral-100 bg-neutral-50 px-4 py-3 text-xs text-neutral-600">
          <div className="col-span-2">카테고리</div>
          <div className="col-span-6">제목</div>
          <div className="col-span-2">작성자</div>
          <div className="col-span-2">등록일</div>
        </div>

        {loading ? (
          <div className="p-5 text-sm text-neutral-600">게시글 불러오는 중…</div>
        ) : errorMsg ? (
          <div className="p-5 text-sm text-red-600">{errorMsg}</div>
        ) : posts.length === 0 ? (
          <div className="p-5 text-sm text-neutral-600">게시글이 없어요.</div>
        ) : (
          <div className="divide-y divide-neutral-100">
            {posts.map((p) => {
              const author = p.author_id ? authorMap[p.author_id] ?? "알 수 없음" : "알 수 없음";
              return (
                <Link key={p.id} href={`/community/${slug}/${p.id}`} className="grid grid-cols-12 gap-2 px-4 py-3 hover:bg-neutral-50">
                  <div className="col-span-2 text-xs text-neutral-700">{board.name}</div>
                  <div className="col-span-6 text-sm font-medium text-neutral-900 truncate">{p.title}</div>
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
