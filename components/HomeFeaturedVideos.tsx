// components/HomeFeaturedVideos.tsx
"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import HoverVideoPreview from "@/components/HoverVideoPreview";

type ApiItem = {
  id: number;
  created_at: string;
  video_url: string;
  relation: string;
};

type VideoCard = {
  title: string;
  channel: string;
  thumbnail: string;
  youtubeId: string;
  videoUrl: string;
};

function extractYouTubeId(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtu.be")) return u.pathname.replace("/", "") || null;

    if (u.hostname.includes("youtube.com")) {
      const v = u.searchParams.get("v");
      if (v) return v;
      const parts = u.pathname.split("/").filter(Boolean);
      const idx = parts.indexOf("embed");
      if (idx >= 0 && parts[idx + 1]) return parts[idx + 1];
      const shortsIdx = parts.indexOf("shorts");
      if (shortsIdx >= 0 && parts[shortsIdx + 1]) return parts[shortsIdx + 1];
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchOEmbed(videoUrl: string) {
  // 유튜브 oEmbed (키 없이 title/author_name/thumbnail_url 얻기)
  const u = new URL("https://www.youtube.com/oembed");
  u.searchParams.set("format", "json");
  u.searchParams.set("url", videoUrl);

  const res = await fetch(u.toString());
  if (!res.ok) throw new Error("oembed_failed");
  return (await res.json()) as {
    title?: string;
    author_name?: string;
    thumbnail_url?: string;
  };
}

export default function HomeFeaturedVideos() {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<ApiItem[]>([]);
  const [cards, setCards] = useState<VideoCard[]>([]);
  const [expanded, setExpanded] = useState(false);

  const [page, setPage] = useState(0);
  const timerRef = useRef<number | null>(null);

  const pageSize = 4;

  const pageCount = useMemo(() => {
    if (cards.length === 0) return 1;
    return Math.max(1, Math.ceil(cards.length / pageSize));
  }, [cards.length]);

  const currentSlice = useMemo(() => {
    if (expanded) return cards.slice(0, 8);
    const start = page * pageSize;
    return cards.slice(start, start + pageSize);
  }, [cards, expanded, page]);

  const next = () => setPage((p) => (p + 1) % pageCount);
  const prev = () => setPage((p) => (p - 1 + pageCount) % pageCount);

  // 데이터 로드
  useEffect(() => {
    let mounted = true;

    (async () => {
      try {
        setLoading(true);

        const res = await fetch("/api/public/video-promos", { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json?.error ?? "fetch_failed");

        const list = (json?.items ?? []) as ApiItem[];
        if (!mounted) return;

        setItems(list);

        // oEmbed로 title/channel/thumbnail 구성
        const valid = list
          .map((x) => {
            const id = extractYouTubeId(x.video_url);
            return id ? { ...x, youtubeId: id } : null;
          })
          .filter(Boolean) as Array<ApiItem & { youtubeId: string }>;

        // 같은 영상 중복 제거(유튜브ID 기준)
        const uniq: Array<ApiItem & { youtubeId: string }> = [];
        const seen = new Set<string>();
        for (const v of valid) {
          if (seen.has(v.youtubeId)) continue;
          seen.add(v.youtubeId);
          uniq.push(v);
        }

        const metaMap = new Map<string, { title: string; channel: string; thumbnail: string }>();

        await Promise.all(
          uniq.slice(0, 40).map(async (v) => {
            try {
              const o = await fetchOEmbed(v.video_url);
              const title = (o.title ?? "홍보 영상").toString();
              const channel = (o.author_name ?? "Creator").toString();
              const thumbnail = (o.thumbnail_url ?? "").toString();
              metaMap.set(v.youtubeId, { title, channel, thumbnail });
            } catch {
              // oEmbed 실패 시 최소 fallback
              metaMap.set(v.youtubeId, {
                title: "홍보 영상",
                channel: "Creator",
                thumbnail: `https://i.ytimg.com/vi/${v.youtubeId}/hqdefault.jpg`,
              });
            }
          })
        );

        const built: VideoCard[] = uniq.map((v) => {
          const m = metaMap.get(v.youtubeId);
          return {
            title: m?.title ?? "홍보 영상",
            channel: m?.channel ?? "Creator",
            thumbnail: m?.thumbnail ?? `https://i.ytimg.com/vi/${v.youtubeId}/hqdefault.jpg`,
            youtubeId: v.youtubeId,
            videoUrl: v.video_url,
          };
        });

        if (!mounted) return;
        setCards(built);
        setPage(0);
      } catch {
        if (!mounted) return;
        setItems([]);
        setCards([]);
        setPage(0);
      } finally {
        if (!mounted) return;
        setLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  // 3분 자동 넘김(펼쳐진 상태면 일단 멈춤)
  useEffect(() => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;

    if (expanded) return;
    if (cards.length <= pageSize) return;

    timerRef.current = window.setInterval(() => {
      setPage((p) => (p + 1) % pageCount);
    }, 180_000);

    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      timerRef.current = null;
    };
  }, [cards.length, expanded, pageCount]);

  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="text-lg font-semibold">크리에이터 영상</div>
          <div className="mt-1 text-sm text-neutral-600">
            포인트 상점 ‘영상 홍보 신청’에서 승인된 영상이 시간대에 맞춰 자동으로 노출돼요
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

          <Link href="/creators" className="text-sm text-neutral-700 hover:underline">
            더 보기 이동
          </Link>
        </div>
      </div>

      {/* 상단 컨트롤(좌/우) */}
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs text-neutral-500">
          {expanded ? (
            <>총 {cards.length}개 중 8개 표시</>
          ) : (
            <>
              {cards.length === 0 ? "0" : page + 1}/{pageCount} 페이지 · 3분마다 자동 변경
            </>
          )}
        </div>

        {!expanded && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={prev}
              className="rounded-md border border-neutral-200 bg-white px-3 py-1.5 text-sm hover:bg-neutral-50"
              aria-label="prev"
              title="이전"
            >
              {"<"}
            </button>
            <button
              type="button"
              onClick={next}
              className="rounded-md border border-neutral-200 bg-white px-3 py-1.5 text-sm hover:bg-neutral-50"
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
        <HoverVideoPreview items={currentSlice} aspectClassName="aspect-[1280/1080]" />
      )}
    </section>
  );
}
