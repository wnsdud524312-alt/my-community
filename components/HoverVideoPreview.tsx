// components/HoverVideoPreview.tsx
"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type VideoItem = {
  title: string;
  channel: string;
  thumbnail: string;
  youtubeId: string; // ✅ 반드시 11자리 ID만
};

type OpenMode = "hover" | "click";

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

function loadYouTubeIframeAPI(): Promise<void> {
  return new Promise((resolve) => {
    if (window.YT && window.YT.Player) {
      resolve();
      return;
    }

    const existing = document.getElementById("yt-iframe-api");
    if (existing) {
      const check = () => {
        if (window.YT && window.YT.Player) resolve();
        else setTimeout(check, 50);
      };
      check();
      return;
    }

    const tag = document.createElement("script");
    tag.id = "yt-iframe-api";
    tag.src = "https://www.youtube.com/iframe_api";
    document.body.appendChild(tag);

    window.onYouTubeIframeAPIReady = () => resolve();
  });
}

export default function HoverVideoPreview({ items }: { items: VideoItem[] }) {
  const timerRef = useRef<number | null>(null);

  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<VideoItem | null>(null);
  const [mode, setMode] = useState<OpenMode>("hover");

  const playerRef = useRef<any>(null);
  const hostId = useMemo(
    () => `yt-player-${Math.random().toString(16).slice(2)}`,
    []
  );

  const clearTimer = () => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const openVideo = (item: VideoItem, openMode: OpenMode) => {
    clearTimer();
    setMode(openMode);
    setActive(item);
    setOpen(true);
  };

  const onHover = (item: VideoItem) => {
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      openVideo(item, "hover");
    }, 2000);
  };

  const onLeave = () => clearTimer();

  const destroyPlayer = () => {
    if (playerRef.current) {
      try {
        playerRef.current.destroy();
      } catch {}
      playerRef.current = null;
    }
  };

  const close = () => {
    setOpen(false);
    setActive(null);
    destroyPlayer();
  };

  // ESC로 닫기
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 모달이 열릴 때 플레이어 생성 + 재생
  useEffect(() => {
    if (!open || !active) return;

    let cancelled = false;

    const start = async () => {
      await loadYouTubeIframeAPI();
      if (cancelled) return;

      destroyPlayer();

      const shouldMute = mode === "hover";

      playerRef.current = new window.YT.Player(hostId, {
        videoId: active.youtubeId,
        playerVars: {
          autoplay: 1,
          controls: 1,
          rel: 0,
          playsinline: 1,
        },
        events: {
          onReady: (event: any) => {
            try {
              if (shouldMute) {
                event.target.mute();
              } else {
                event.target.unMute();
                event.target.setVolume(20); // ✅ 클릭 시 시작 볼륨 20%
              }
              event.target.playVideo(); // ✅ autoplay 보강
            } catch (e) {
              console.error("YT onReady play error:", e);
            }
          },
          onError: (e: any) => {
            console.error("YT player error:", e);
          },
        },
      });
    };

    start();

    return () => {
      cancelled = true;
    };
  }, [open, active, mode, hostId]);

  return (
    <>
      {/* Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((v) => (
          <div
            key={v.youtubeId}
            onMouseEnter={() => onHover(v)}
            onMouseLeave={onLeave}
            onClick={() => openVideo(v, "click")} // ✅ 클릭: 즉시 열기
            className="group cursor-pointer overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
          >
            <div
              className="aspect-video w-full bg-neutral-200"
              style={{
                backgroundImage: `url(${v.thumbnail})`,
                backgroundSize: "cover",
                backgroundPosition: "center",
              }}
            />
            <div className="p-4">
              <div className="line-clamp-2 text-sm font-semibold group-hover:underline">
                {v.title}
              </div>
              <div className="mt-2 text-xs text-neutral-500">{v.channel}</div>
              <div className="mt-2 text-xs text-neutral-400">
                마우스로 미리보기 · 클릭시 바로 재생
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Modal */}
      {open && active && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={close}
        >
          <div
            className="w-full max-w-4xl overflow-hidden rounded-2xl bg-black shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 bg-neutral-900 px-4 py-3">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-white">
                  {active.title}
                </div>
                <div className="truncate text-xs text-white/70">{active.channel}</div>
              </div>
              <button
                onClick={close}
                className="rounded-lg bg-white/10 px-3 py-1.5 text-xs text-white hover:bg-white/20"
              >
                닫기 (ESC)
              </button>
            </div>

            <div className="aspect-video w-full bg-black">
              {/* ✅ 여기에 유튜브 플레이어가 붙음 */}
              <div id={hostId} className="h-full w-full" />
            </div>

            <div className="bg-neutral-950 px-4 py-3 text-xs text-white/70">
              {mode === "hover"
                ? "미리보기는 자동재생 때문에 무음으로 시작해요."
                : "클릭 재생은 볼륨 20%로 시작해요."}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
