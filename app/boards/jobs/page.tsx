// app/boards/jobs/page.tsx
"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import Adminpager from "@/components/Adminpager";

type PostRow = {
  id: number;
  title: string;
  created_at: string;
  author_id: string | null;
  jobs_category_id: number | null;
};

type ProfileRow = {
  id: string;
  nickname_full: string | null;
};

type JobsCategory = {
  id: number;
  name: string;
  is_active?: boolean;
};

type BoardBanner = {
  id: number;
  board_slug: string;
  slot: number;
  image_url: string | null;
  link_url: string | null;
  updated_at: string | null;
};

const NOTICEBOARD_ID_JOBS = 1;
const PAGE_SIZE = 20;

// ✅ 구인구직 배너는 board_banners에서 jobs / slot 1,2 사용
const JOBS_BANNER_BOARD_SLUG = "jobs";
const JOBS_BANNER_SLOTS = [1, 2] as const;

// ✅ Storage 버킷명 (AdminAdsPage에서 쓰는 것과 동일해야 함)
const ADS_BUCKET = "ads";

// ✅ 여기 내용을 수정하면, 구인구직 페이지 우측 상단 "안내" 박스에 표시돼요.
const JOBS_NOTICE_TEXT = `📣 구인구직 게시판 이용 안내 📣

✅ 구인구직 게시판을 통한 구인구직 활동중 발생하는 피해에 대해서 플레이그라운드가 책임지지 않습니다.
✅ 연락처/외부링크 공유는 신중히 해주시고 연락망은 꼭 포함하여 작성 부탁드립니다.
✅ 열정페이 강요글은 삭제 사유 입니다. (반복되는 열정 페이글 작성은 계정 차단까지 될 수 있음.)

💡 팁
- 제목에 역할(예: 편집자/썸네일/디자인 등)을 적으면 검색하여 찾기 쉬워요
- 인원이 구해진 경우에는 추가 연락을 받지 않기 위해 카테고리 수정을 추천드립니다 (완료/마감 카테고리).`;

// ✅ image_url이 public URL이든(storage path든) 안전하게 표시되도록 보정 (mypage와 동일)
function resolveBannerSrc(imageUrl: string | null | undefined) {
  const v = (imageUrl ?? "").trim();
  if (!v) return "";

  // 이미 http(s)면 그대로 사용
  if (v.startsWith("http://") || v.startsWith("https://")) return v;

  // storage path면 publicUrl로 변환
  const { data } = supabase.storage.from(ADS_BUCKET).getPublicUrl(v);
  return data?.publicUrl ?? "";
}

function clampPage(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

export default function JobsBoardPage() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  const [q, setQ] = useState("");
  const [categories, setCategories] = useState<JobsCategory[]>([]);
  const [categoryId, setCategoryId] = useState<number | "all">("all");

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [posts, setPosts] = useState<PostRow[]>([]);
  const [profilesMap, setProfilesMap] = useState<Record<string, string>>({});
  const [totalCount, setTotalCount] = useState(0);

  const [page, setPage] = useState(1);

  // ✅ 배너(2개)
  const [banners, setBanners] = useState<BoardBanner[]>([]);
  const bannerBySlot = useMemo(() => {
    const m: Record<number, BoardBanner> = {};
    for (const b of banners) m[Number(b.slot)] = b;
    return m;
  }, [banners]);

  // ✅ slot별 이미지 src 보정값
  const bannerSrc1 = useMemo(() => resolveBannerSrc(bannerBySlot[1]?.image_url), [bannerBySlot]);
  const bannerSrc2 = useMemo(() => resolveBannerSrc(bannerBySlot[2]?.image_url), [bannerBySlot]);

  useEffect(() => {
    let mounted = true;

    const init = async () => {
      const { data } = await supabase.auth.getSession();
      if (!mounted) return;

      setIsLoggedIn(!!data.session);
      setCheckingAuth(false);

      const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
        if (!mounted) return;
        setIsLoggedIn(!!session);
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
    (async () => {
      const { data, error } = await supabase.from("jobs_categories").select("id, name, is_active").order("id", { ascending: true });

      if (error) {
        console.error("jobs_categories fetch error:", error);
        setCategories([]);
        return;
      }

      const list = (data ?? []) as JobsCategory[];
      setCategories(list.filter((c) => c.is_active !== false));
    })();
  }, []);

  // ✅ 구인구직 배너 로드 (jobs / slot 1,2)
  useEffect(() => {
    let mounted = true;

    (async () => {
      const { data, error } = await supabase
        .from("board_banners")
        .select("id, board_slug, slot, image_url, link_url, updated_at")
        .eq("board_slug", JOBS_BANNER_BOARD_SLUG)
        .in("slot", [...JOBS_BANNER_SLOTS])
        .order("slot", { ascending: true });

      if (!mounted) return;

      if (error) {
        console.error("jobs banners fetch error:", error);
        setBanners([]);
        return;
      }

      setBanners((data ?? []) as BoardBanner[]);
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const categoryNameMap = useMemo(() => {
    const m: Record<number, string> = {};
    categories.forEach((c) => (m[c.id] = c.name));
    return m;
  }, [categories]);

  // ✅ 검색/필터 바뀌면 1페이지로
  useEffect(() => {
    setPage(1);
  }, [q, categoryId]);

  const pageCount = useMemo(() => Math.max(1, Math.ceil(totalCount / PAGE_SIZE)), [totalCount]);

  // ✅ totalCount 갱신되면 page가 초과하지 않게 보정
  useEffect(() => {
    setPage((p) => clampPage(p, 1, pageCount));
  }, [pageCount]);

  useEffect(() => {
    let mounted = true;

    const fetchPage = async () => {
      setLoading(true);
      setErrorMsg(null);

      try {
        const safePage = clampPage(page, 1, Math.max(1, pageCount || 1));
        const from = (safePage - 1) * PAGE_SIZE;
        const to = from + PAGE_SIZE - 1;

        const keyword = q.trim();
        let authorIds: string[] = [];

        // ✅ 작성자 검색용: profiles에서 nickname_full 검색해서 authorIds 확보
        if (keyword) {
          const { data: profs, error: profErr } = await supabase.from("profiles").select("id").ilike("nickname_full", `%${keyword}%`).limit(300);
          if (!profErr && profs) authorIds = (profs as any[]).map((r) => r.id).filter(Boolean);
        }

        let query = supabase
          .from("posts")
          .select("id, title, created_at, author_id, jobs_category_id", { count: "exact" })
          .eq("noticeboard_id", NOTICEBOARD_ID_JOBS)
          .eq("is_removed_by_admin", false)
          .eq("is_hidden_by_reports", false);

        if (categoryId !== "all") query = query.eq("jobs_category_id", categoryId);

        if (keyword) {
          if (authorIds.length > 0) {
            query = query.or(`title.ilike.%${keyword}%,author_id.in.(${authorIds.join(",")})`);
          } else {
            query = query.ilike("title", `%${keyword}%`);
          }
        }

        const { data, error, count } = await query.order("id", { ascending: false }).range(from, to);

        if (!mounted) return;

        if (error) {
          // ✅ 마지막 페이지 초과/범위 에러류 대응: 페이지를 pageCount로 보정
          const status = (error as any)?.status;
          if (status === 416) {
            setPage((p) => Math.max(1, p - 1));
            setPosts([]);
            setProfilesMap({});
            setLoading(false);
            return;
          }

          console.error("posts fetch error:", error);
          setErrorMsg("게시글을 불러오지 못했어요.");
          setPosts([]);
          setTotalCount(0);
          setProfilesMap({});
          setLoading(false);
          return;
        }

        const list = (data ?? []) as PostRow[];
        setPosts(list);

        const nextTotal = count ?? 0;
        setTotalCount(nextTotal);

        // ✅ count 기반으로 pageCount가 줄어들면, 현재 페이지가 넘어갈 수 있으니 보정
        const nextPageCount = Math.max(1, Math.ceil(nextTotal / PAGE_SIZE));
        if (safePage > nextPageCount) {
          setPage(nextPageCount);
          setLoading(false);
          return;
        }

        const ids = Array.from(new Set(list.map((p) => p.author_id).filter((v): v is string => !!v)));
        if (ids.length > 0) {
          const { data: profs2, error: profErr2 } = await supabase.from("profiles").select("id, nickname_full").in("id", ids);
          if (!mounted) return;

          if (!profErr2 && profs2) {
            const m: Record<string, string> = {};
            (profs2 as ProfileRow[]).forEach((r) => {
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
      } catch (e) {
        if (!mounted) return;
        console.error(e);
        setErrorMsg("게시글을 불러오지 못했어요.");
        setLoading(false);
      }
    };

    fetchPage();

    return () => {
      mounted = false;
    };
  }, [page, q, categoryId, pageCount]);

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
      <div className="md:col-span-8 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-lg font-semibold">구인구직</div>
            <div className="mt-1 text-sm text-neutral-600">팀원을 찾아보세요</div>
          </div>

          {isLoggedIn && (
            <Link href="/boards/jobs/write" className="rounded-md bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-800">
              글쓰기
            </Link>
          )}
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm space-y-3">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="제목/작성자(닉네임#코드) 검색"
            className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm"
          />

          <div className="flex flex-wrap items-center gap-2">
            <div className="text-xs text-neutral-600">카테고리</div>
            <select
              value={categoryId === "all" ? "all" : String(categoryId)}
              onChange={(e) => {
                const v = e.target.value;
                setCategoryId(v === "all" ? "all" : Number(v));
              }}
              className="rounded-md border border-neutral-200 px-3 py-2 text-sm"
            >
              <option value="all">전체</option>
              {categories.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name}
                </option>
              ))}
            </select>

            <div className="ml-auto text-xs text-neutral-500">{loading ? "불러오는 중…" : `${totalCount}개`}</div>
          </div>
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-white shadow-sm overflow-hidden">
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
                const cat = p.jobs_category_id && categoryNameMap[p.jobs_category_id] ? categoryNameMap[p.jobs_category_id] : "-";
                const author = p.author_id ? profilesMap[p.author_id] ?? "크리에이터#(알수없음)" : "크리에이터#(알수없음)";

                return (
                  <Link key={p.id} href={`/boards/jobs/${p.id}`} className="grid grid-cols-12 gap-2 px-4 py-3 text-sm hover:bg-neutral-50">
                    <div className="col-span-2 truncate text-xs text-neutral-700">{cat}</div>
                    <div className="col-span-6 truncate font-medium text-neutral-900">{p.title}</div>
                    <div className="col-span-2 truncate text-xs text-neutral-700">{author}</div>
                    <div className="col-span-2 text-xs text-neutral-500">{new Date(p.created_at).toLocaleDateString("ko-KR")}</div>
                  </Link>
                );
              })}
            </div>
          )}

          {/* ✅ Adminpager (번호 클릭/점프) */}
          <div className="border-t bg-white px-4 py-3">
            <Adminpager
              page={page}
              pageCount={pageCount}
              disabled={loading}
              onChange={(next) => setPage(next)}
            />
          </div>
        </div>

        {!checkingAuth && !isLoggedIn && <div className="text-xs text-neutral-500">글쓰기는 로그인 후 사용할 수 있어요.</div>}
      </div>

      <aside className="md:col-span-4">
        <div className="sticky top-6 space-y-4">
          {/* ✅ 오른쪽 상단: 안내 박스 */}
          <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm">
            <div className="text-sm font-semibold">안내</div>
            <div className="mt-2 whitespace-pre-wrap text-sm text-neutral-700">{JOBS_NOTICE_TEXT}</div>
            <div className="mt-3 text-xs text-neutral-400">* 안내 사항은 상황에 따라 변경 될 수 있습니다.</div>
          </div>

          {/* ✅ 배너 광고 1 (board_banners: jobs / slot 1) */}
          <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm">
            <div className="text-sm font-semibold">배너 광고 1</div>

            {bannerSrc1 ? (
              bannerBySlot[1]?.link_url ? (
                <Link
                  href={bannerBySlot[1].link_url}
                  className="mt-3 block overflow-hidden rounded-xl border border-neutral-200 bg-white hover:opacity-95"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={bannerSrc1} alt="jobs-banner-1" className="h-[220px] w-full object-cover" />
                </Link>
              ) : (
                <div className="mt-3 overflow-hidden rounded-xl border border-neutral-200 bg-white">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={bannerSrc1} alt="jobs-banner-1" className="h-[220px] w-full object-cover" />
                </div>
              )
            ) : (
              <div className="mt-3 h-[220px] rounded-xl bg-neutral-100 flex items-center justify-center text-xs text-neutral-500">
                등록된 배너가 없어요. (jobs / slot 1)
              </div>
            )}
          </div>

          {/* ✅ 배너 광고 2 (board_banners: jobs / slot 2) */}
          <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm">
            <div className="text-sm font-semibold">배너 광고 2</div>

            {bannerSrc2 ? (
              bannerBySlot[2]?.link_url ? (
                <Link
                  href={bannerBySlot[2].link_url}
                  className="mt-3 block overflow-hidden rounded-xl border border-neutral-200 bg-white hover:opacity-95"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={bannerSrc2} alt="jobs-banner-2" className="h-[220px] w-full object-cover" />
                </Link>
              ) : (
                <div className="mt-3 overflow-hidden rounded-xl border border-neutral-200 bg-white">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={bannerSrc2} alt="jobs-banner-2" className="h-[220px] w-full object-cover" />
                </div>
              )
            ) : (
              <div className="mt-3 h-[220px] rounded-xl bg-neutral-100 flex items-center justify-center text-xs text-neutral-500">
                등록된 배너가 없어요. (jobs / slot 2)
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
