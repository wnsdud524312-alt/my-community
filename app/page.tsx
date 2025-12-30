// app/page.tsx
"use client";

import Link from "next/link";
import HoverVideoPreview from "@/components/HoverVideoPreview";
import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

type EventCard = { title: string; href: string; image: string };

type HomeEventTileApiItem = {
  slot: number;
  title: string;
  image_url: string;
  link_url: string | null;
};

type PromoItem = {
  application_id: number;
  slot_id: number;
  starts_at: string;
  ends_at: string;
  text: string | null;
  link: string | null;
};

type VideoPromoApiItem = {
  id: number;
  created_at: string;
  video_url: string;
  relation?: string;
};

type VideoCard = {
  title: string;
  channel: string;
  thumbnail: string;
  youtubeId: string;
};

type HomePostItem = {
  id: number;
  title: string;
  created_at: string;
  author_id: string | null;
  noticeboard_id: number | null;
};

type Noticeboard = {
  id: number;
  slug: string;
  name: string;
  group_key: string;
  is_active: boolean;
  sort_order: number;
  created_at?: string | null;
};

type ProfileRow = { id: string; nickname_full: string | null };

const COMMUNITY_GROUP_KEY = "community";
const NOTICEBOARD_ID_JOBS = 1;

/** ===== 공통 유틸 ===== */
function isSafeHttpUrl(url: string) {
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

function isSafeHref(href: string) {
  if (!href) return false;
  if (href.startsWith("/")) return true;
  return isSafeHttpUrl(href);
}

function normalizeTilesToEvents(items: HomeEventTileApiItem[]): EventCard[] {
  const bySlot = new Map<number, HomeEventTileApiItem>();
  for (const it of items ?? []) {
    const s = Number(it.slot);
    if (s >= 1 && s <= 4) bySlot.set(s, it);
  }

  const out: EventCard[] = [];
  for (let s = 1; s <= 4; s++) {
    const it = bySlot.get(s);
    if (!it) continue;

    const title = (it.title ?? "").toString().trim();
    const image = (it.image_url ?? "").toString().trim();
    const href = (it.link_url ?? "").toString().trim();

    if (!title || !image) continue;

    out.push({
      title,
      image,
      href: href && isSafeHref(href) ? href : "#",
    });
  }
  return out;
}

function uniq<T>(arr: T[]) {
  return Array.from(new Set(arr));
}

/** =======================
 *  1) PromoTicker
 * ======================= */
function PromoTicker() {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<PromoItem[]>([]);
  const [idx, setIdx] = useState(0);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const rotationTimerRef = useRef<number | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const current = useMemo(() => {
    if (!items.length) return null;
    const safeIdx = ((idx % items.length) + items.length) % items.length;
    return items[safeIdx] ?? null;
  }, [items, idx]);

  const clearTimers = () => {
    if (rotationTimerRef.current) window.clearInterval(rotationTimerRef.current);
    if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
    rotationTimerRef.current = null;
    pollTimerRef.current = null;
  };

  const startRotation = () => {
    if (rotationTimerRef.current) window.clearInterval(rotationTimerRef.current);
    rotationTimerRef.current = window.setInterval(() => setIdx((v) => v + 1), 180_000);
  };

  const load = async () => {
    setErrMsg(null);
    setLoading(true);

    const { data, error } = await supabase.rpc("rpc_point_shop_public_text_promos");

    if (error) {
      console.error("rpc_point_shop_public_text_promos error:", error);
      setItems([]);
      setErrMsg("홍보 문구를 불러오지 못했어요.");
      setLoading(false);
      return;
    }

    const list = (data ?? []) as PromoItem[];
    setItems(list);
    setIdx((prev) => (list.length ? prev % list.length : 0));
    setLoading(false);
  };

  useEffect(() => {
    load();
    startRotation();

    pollTimerRef.current = window.setInterval(() => load(), 30_000);

    return () => clearTimers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onPrev = () => {
    if (!items.length) return;
    setIdx((v) => v - 1);
    startRotation();
  };
  const onNext = () => {
    if (!items.length) return;
    setIdx((v) => v + 1);
    startRotation();
  };

  const displayText =
    loading
      ? "홍보 문구 불러오는 중…"
      : items.length === 0
        ? "신청 받은 홍보 문구가 없습니다. 포인트 상점에서 신청 해주세요."
        : (current?.text ?? "홍보 문구가 비어 있어요.");

  const link = current?.link ?? null;
  const clickable = !!link && isSafeHttpUrl(link);

  return (
    <section className="rounded-2xl border border-neutral-200 bg-white shadow-sm">
      <div className="flex items-stretch gap-2 p-3 md:p-4">
        <button
          type="button"
          onClick={onPrev}
          disabled={loading || items.length <= 1}
          className="shrink-0 rounded-xl border border-neutral-200 bg-white px-3 text-sm hover:bg-neutral-50 disabled:opacity-40"
          aria-label="이전 홍보 문구"
          title="이전"
        >
          {"<"}
        </button>

        {clickable ? (
          <a
            href={link!}
            target="_blank"
            rel="noreferrer"
            className="min-w-0 flex-1 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-900 hover:bg-neutral-100"
            title="클릭하면 링크로 이동해요"
          >
            <div className="truncate">
              <span className="mr-2 inline-flex items-center rounded-full bg-white px-2 py-0.5 text-[11px] text-neutral-700 ring-1 ring-neutral-200">
                홍보
              </span>
              {displayText}
            </div>
            {!!errMsg && <div className="mt-1 text-xs text-red-600">{errMsg}</div>}
          </a>
        ) : (
          <div className="min-w-0 flex-1 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-900">
            <div className="truncate">
              <span className="mr-2 inline-flex items-center rounded-full bg-white px-2 py-0.5 text-[11px] text-neutral-700 ring-1 ring-neutral-200">
                홍보
              </span>
              {displayText}
            </div>
            {!!errMsg && <div className="mt-1 text-xs text-red-600">{errMsg}</div>}
          </div>
        )}

        <button
          type="button"
          onClick={onNext}
          disabled={loading || items.length <= 1}
          className="shrink-0 rounded-xl border border-neutral-200 bg-white px-3 text-sm hover:bg-neutral-50 disabled:opacity-40"
          aria-label="다음 홍보 문구"
          title="다음"
        >
          {">"}
        </button>
      </div>

      <div className="border-t border-neutral-100 px-4 py-2 text-[11px] text-neutral-500">
        {items.length > 0 ? (
          <span>{items.length}개 문구 · 3분마다 자동 변경 · 버튼으로 즉시 넘김</span>
        ) : (
          <span>홍보문구 신청방법 : 상단 보유 포인트 클릭 후 포인트 상점 바로가기 클릭하여 신청</span>
        )}
      </div>
    </section>
  );
}

/** =======================
 *  2) FeaturedVideos
 * ======================= */
function extractYouTubeId(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtu.be")) return u.pathname.replace("/", "") || null;

    if (u.hostname.includes("youtube.com")) {
      const v = u.searchParams.get("v");
      if (v) return v;

      const parts = u.pathname.split("/").filter(Boolean);
      const embedIdx = parts.indexOf("embed");
      if (embedIdx >= 0 && parts[embedIdx + 1]) return parts[embedIdx + 1];

      const shortsIdx = parts.indexOf("shorts");
      if (shortsIdx >= 0 && parts[shortsIdx + 1]) return parts[shortsIdx + 1];
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchOEmbed(videoUrl: string) {
  const u = new URL("https://www.youtube.com/oembed");
  u.searchParams.set("format", "json");
  u.searchParams.set("url", videoUrl);

  const res = await fetch(u.toString());
  if (!res.ok) throw new Error("oembed_failed");
  return (await res.json()) as { title?: string; author_name?: string; thumbnail_url?: string };
}

function FeaturedVideos() {
  const [loading, setLoading] = useState(true);
  const [cards, setCards] = useState<VideoCard[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [page, setPage] = useState(0);

  const pageSize = 4;

  const pageCount = useMemo(() => {
    if (cards.length === 0) return 1;
    return Math.max(1, Math.ceil(cards.length / pageSize));
  }, [cards.length]);

  const visible = useMemo(() => {
    if (expanded) return cards.slice(0, 8);
    const start = page * pageSize;
    return cards.slice(start, start + pageSize);
  }, [cards, expanded, page]);

  const rotationTimerRef = useRef<number | null>(null);

  const resetRotation = () => {
    if (rotationTimerRef.current) window.clearInterval(rotationTimerRef.current);
    rotationTimerRef.current = null;

    if (expanded) return;
    if (cards.length <= pageSize) return;

    rotationTimerRef.current = window.setInterval(() => {
      setPage((p) => (p + 1) % pageCount);
    }, 180_000);
  };

  const onPrev = () => {
    if (expanded) return;
    setPage((p) => (p - 1 + pageCount) % pageCount);
    resetRotation();
  };

  const onNext = () => {
    if (expanded) return;
    setPage((p) => (p + 1) % pageCount);
    resetRotation();
  };

  useEffect(() => {
    let mounted = true;

    (async () => {
      try {
        setLoading(true);

        const res = await fetch("/api/public/video-promos", { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json?.error ?? "fetch_failed");

        const items = (json?.items ?? []) as VideoPromoApiItem[];

        const uniqList: Array<{ youtubeId: string; url: string }> = [];
        const seen = new Set<string>();

        for (const it of items) {
          const id = extractYouTubeId(it.video_url);
          if (!id) continue;
          if (seen.has(id)) continue;
          seen.add(id);
          uniqList.push({ youtubeId: id, url: it.video_url });
        }

        const built: VideoCard[] = await Promise.all(
          uniqList.slice(0, 60).map(async (v) => {
            try {
              const o = await fetchOEmbed(v.url);
              return {
                youtubeId: v.youtubeId,
                title: (o.title ?? "홍보 영상").toString(),
                channel: (o.author_name ?? "Creator").toString(),
                thumbnail:
                  (o.thumbnail_url ?? "").toString() ||
                  `https://i.ytimg.com/vi/${v.youtubeId}/hqdefault.jpg`,
              };
            } catch {
              return {
                youtubeId: v.youtubeId,
                title: "홍보 영상",
                channel: "Creator",
                thumbnail: `https://i.ytimg.com/vi/${v.youtubeId}/hqdefault.jpg`,
              };
            }
          })
        );

        if (!mounted) return;
        setCards(built);
        setPage(0);
      } catch {
        if (!mounted) return;
        setCards([]);
        setPage(0);
      } finally {
        if (!mounted) return;
        setLoading(false);
      }
    })();

    return () => {
      mounted = false;
      if (rotationTimerRef.current) window.clearInterval(rotationTimerRef.current);
      rotationTimerRef.current = null;
    };
  }, []);

  useEffect(() => {
    resetRotation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards.length, expanded, pageCount]);

  const hoverItems = useMemo(
    () =>
      visible.map((v) => ({
        title: v.title,
        channel: v.channel,
        thumbnail: v.thumbnail,
        youtubeId: v.youtubeId,
      })),
    [visible]
  );

  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="text-lg font-semibold">크리에이터 영상</div>
          <div className="mt-1 text-sm text-neutral-600">
            승인된 영상 홍보 신청이 시간대에 맞춰 자동으로 노출돼요
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
          >
            {expanded ? "접기" : "더 보기"}
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <div className="text-xs text-neutral-500">
          {expanded ? <>총 {cards.length}개 중 8개 표시</> : <>{cards.length === 0 ? "0" : page + 1}/{pageCount} · 3분마다 다음 4개로 변경</>}
        </div>

        {!expanded && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onPrev}
              disabled={loading || cards.length <= pageSize}
              className="rounded-md border border-neutral-200 bg-white px-3 py-1.5 text-sm hover:bg-neutral-50 disabled:opacity-40"
              aria-label="prev"
              title="이전"
            >
              {"<"}
            </button>
            <button
              type="button"
              onClick={onNext}
              disabled={loading || cards.length <= pageSize}
              className="rounded-md border border-neutral-200 bg-white px-3 py-1.5 text-sm hover:bg-neutral-50 disabled:opacity-40"
              aria-label="next"
              title="다음"
            >
              {">"}
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 text-sm text-neutral-600 shadow-sm">
          불러오는 중…
        </div>
      ) : cards.length === 0 ? (
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 text-sm text-neutral-600 shadow-sm">
          승인된 영상 홍보 신청이 없습니다. 포인트 상점에서 신청 해주세요.
        </div>
      ) : (
        <HoverVideoPreview items={hoverItems} />
      )}
    </section>
  );
}

/** =======================
 *  3) Home
 * ======================= */
export default function Home() {
  const [eventTiles, setEventTiles] = useState<EventCard[]>([]);
  const [eventTilesLoading, setEventTilesLoading] = useState(true);

  const [jobsLoading, setJobsLoading] = useState(true);
  const [jobsErr, setJobsErr] = useState<string | null>(null);
  const [jobsPosts, setJobsPosts] = useState<HomePostItem[]>([]);

  const [commLoading, setCommLoading] = useState(true);
  const [commErr, setCommErr] = useState<string | null>(null);
  const [commPosts, setCommPosts] = useState<HomePostItem[]>([]);
  const [commBoards, setCommBoards] = useState<Noticeboard[]>([]);

  const commBoardIdTo = useMemo(() => {
    const m: Record<number, { slug: string; name: string }> = {};
    commBoards.forEach((b) => (m[Number(b.id)] = { slug: b.slug, name: b.name }));
    return m;
  }, [commBoards]);

  /** 이벤트 타일 */
  useEffect(() => {
    let mounted = true;

    (async () => {
      try {
        setEventTilesLoading(true);
        const res = await fetch("/api/public/home-event-tiles", { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json?.error ?? "fetch_failed");

        const items = (json?.items ?? []) as HomeEventTileApiItem[];
        const list = normalizeTilesToEvents(items);

        if (!mounted) return;
        setEventTiles(list);
      } catch {
        if (!mounted) return;
        setEventTiles([]);
      } finally {
        if (!mounted) return;
        setEventTilesLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  /** 구인구직 최신글 */
  useEffect(() => {
    let mounted = true;

    (async () => {
      setJobsLoading(true);
      setJobsErr(null);

      const { data, error } = await supabase
        .from("posts")
        .select("id,title,created_at,author_id,noticeboard_id")
        .eq("noticeboard_id", NOTICEBOARD_ID_JOBS)
        .eq("is_removed_by_admin", false)
        .eq("is_hidden_by_reports", false)
        .order("id", { ascending: false })
        .limit(5);

      if (!mounted) return;

      if (error) {
        console.error("home jobs posts fetch error:", error);
        setJobsErr("구인구직 글을 불러오지 못했어요.");
        setJobsPosts([]);
        setJobsLoading(false);
        return;
      }

      setJobsPosts((data ?? []) as HomePostItem[]);
      setJobsLoading(false);
    })();

    return () => {
      mounted = false;
    };
  }, []);

  /** 커뮤니티 최신글 */
  useEffect(() => {
    let mounted = true;

    (async () => {
      setCommLoading(true);
      setCommErr(null);

      const { data: nb, error: nbErr } = await supabase
        .from("noticeboard")
        .select("id,slug,name,group_key,is_active,sort_order,created_at")
        .eq("group_key", COMMUNITY_GROUP_KEY)
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .order("id", { ascending: true });

      if (!mounted) return;

      if (nbErr) {
        console.error("home community boards fetch error:", nbErr);
        setCommErr("커뮤니티 게시판을 불러오지 못했어요.");
        setCommBoards([]);
        setCommPosts([]);
        setCommLoading(false);
        return;
      }

      const boards = (nb ?? []) as Noticeboard[];
      setCommBoards(boards);

      const boardIds = boards.map((b) => Number(b.id)).filter((n) => Number.isFinite(n));
      if (boardIds.length === 0) {
        setCommPosts([]);
        setCommLoading(false);
        return;
      }

      const { data: posts, error: postsErr } = await supabase
        .from("posts")
        .select("id,title,created_at,author_id,noticeboard_id")
        .in("noticeboard_id", boardIds)
        .eq("is_removed_by_admin", false)
        .eq("is_hidden_by_reports", false)
        .order("id", { ascending: false })
        .limit(5);

      if (!mounted) return;

      if (postsErr) {
        console.error("home community posts fetch error:", postsErr);
        setCommErr("커뮤니티 글을 불러오지 못했어요.");
        setCommPosts([]);
        setCommLoading(false);
        return;
      }

      setCommPosts((posts ?? []) as HomePostItem[]);
      setCommLoading(false);
    })();

    return () => {
      mounted = false;
    };
  }, []);

  /** 공통: 타이틀 only 행 (두 리스트 동일 UI) */
  const TitleRow = ({
    href,
    title,
  }: {
    href: string;
    title: string;
  }) => (
    <Link
      href={href}
      className="block px-5 py-3 hover:bg-neutral-50"
      title={title}
    >
      <div className="truncate text-sm font-medium text-neutral-900">{title}</div>
    </Link>
  );

  return (
    <div className="space-y-10">
      {/* 1) Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm">
        <div
          className="h-[220px] w-full bg-neutral-200 md:h-[200px]"
          style={{
            backgroundImage: `url(/images/www.png)`,
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-transparent" />

        <div className="absolute bottom-0 left-0 right-0 p-5 md:p-7">
          <div className="ml-auto max-w-2xl text-right">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs text-white backdrop-blur">
              <span className="h-1.5 w-1.5 rounded-full bg-white" />
              크리에이터 커뮤니티
            </div>

            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-white md:text-4xl">
              playground
            </h1>

            <p className="mt-2 text-sm text-white/85 md:text-base">
              함께 만들고, 함께 성장하는 크리에이터들의 놀이터
            </p>

            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <Link
                href="/community"
                className="rounded-lg bg-white px-4 py-2 text-sm font-medium text-black hover:bg-white/90"
              >
                커뮤니티 둘러보기
              </Link>
              <Link
                href="/boards/jobs"
                className="rounded-lg bg-black/35 px-4 py-2 text-sm font-medium text-white ring-1 ring-white/25 backdrop-blur hover:bg-black/45"
              >
                구인구직 바로가기
              </Link>
            </div>
          </div>
        </div>
      </section>

      <PromoTicker />
      <FeaturedVideos />

      {/* 3) Event shortcuts */}
      <section className="space-y-4">
        <div className="flex items-end justify-between">
          <div>
            <div className="text-lg font-semibold">이벤트 바로가기</div>
            <div className="mt-1 text-sm text-neutral-600">
              배너 이미지로 바로가기 영역을 만들 수 있어요
            </div>
          </div>
          <Link href="/events" className="text-sm text-neutral-700 hover:underline">
            전체 이벤트
          </Link>
        </div>

        {eventTilesLoading ? (
          <div className="rounded-2xl border border-neutral-200 bg-white p-5 text-sm text-neutral-600 shadow-sm">
            불러오는 중…
          </div>
        ) : eventTiles.length === 0 ? (
          <div className="rounded-2xl border border-neutral-200 bg-white p-5 text-sm text-neutral-600 shadow-sm">
            등록된 이벤트 바로가기가 없습니다. 운영자 페이지에서 설정해 주세요.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {eventTiles.map((e, idx) => {
              const clickable = e.href !== "#" && isSafeHref(e.href);
              const inner = (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={e.image}
                    alt={e.title}
                    className="h-[120px] w-full object-cover md:h-[140px]"
                    loading="lazy"
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent opacity-90" />
                  <div className="absolute bottom-0 left-0 right-0 p-3">
                    <div className="text-sm font-semibold text-white group-hover:underline">
                      {e.title}
                    </div>
                  </div>
                </>
              );

              return clickable ? (
                <Link
                  key={idx}
                  href={e.href}
                  className="group relative overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm"
                  title={e.title}
                >
                  {inner}
                </Link>
              ) : (
                <div
                  key={idx}
                  className="group relative overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm opacity-90"
                  title="링크가 설정되지 않았어요"
                >
                  {inner}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 4) 하단: 좌/우 동일 폭 + 제목만 동일 UI */}
      <section className="grid grid-cols-1 gap-6 md:grid-cols-12">
        {/* 좌: 구인구직 */}
        <div className="md:col-span-6">
          <div className="rounded-2xl border border-neutral-200 bg-white shadow-sm overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-neutral-100 bg-white px-5 py-4">
              <div>
                <div className="text-lg font-semibold">구인구직</div>
                <div className="mt-1 text-sm text-neutral-600">구인구직 게시판 미리보기</div>
              </div>

              <Link
                href="/boards/jobs"
                className="shrink-0 rounded-md bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-800"
              >
                바로가기
              </Link>
            </div>

            {jobsLoading ? (
              <div className="p-5 text-sm text-neutral-600">불러오는 중…</div>
            ) : jobsErr ? (
              <div className="p-5 text-sm text-red-600">{jobsErr}</div>
            ) : jobsPosts.length === 0 ? (
              <div className="p-5 text-sm text-neutral-600">게시글이 없어요.</div>
            ) : (
              <div className="divide-y divide-neutral-100">
                {jobsPosts.map((p) => (
                  <TitleRow key={p.id} href={`/boards/jobs/${p.id}`} title={p.title} />
                ))}
              </div>
            )}
          </div>
        </div>

        {/* 우: 커뮤니티 */}
        <div className="md:col-span-6">
          <div className="rounded-2xl border border-neutral-200 bg-white shadow-sm overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-neutral-100 bg-white px-5 py-4">
              <div>
                <div className="text-lg font-semibold">커뮤니티</div>
                <div className="mt-1 text-sm text-neutral-600"> 커뮤니티 게시판 미리보기</div>
              </div>

              <Link
                href="/community"
                className="shrink-0 rounded-md bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-800"
              >
                바로가기
              </Link>
            </div>

            {commLoading ? (
              <div className="p-5 text-sm text-neutral-600">불러오는 중…</div>
            ) : commErr ? (
              <div className="p-5 text-sm text-red-600">{commErr}</div>
            ) : commPosts.length === 0 ? (
              <div className="p-5 text-sm text-neutral-600">게시글이 없어요.</div>
            ) : (
              <div className="divide-y divide-neutral-100">
                {commPosts.map((p) => {
                  const bid = p.noticeboard_id ? Number(p.noticeboard_id) : NaN;
                  const meta = Number.isFinite(bid) ? commBoardIdTo[bid] : null;
                  const boardSlug = meta?.slug ?? null;
                  const href = boardSlug ? `/community/${boardSlug}/${p.id}` : "/community";
                  return <TitleRow key={p.id} href={href} title={p.title} />;
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="h-4" />
    </div>
  );
}
