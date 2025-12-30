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
    YT: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

function loadYouTubeIframeAPI() {
  return new Promise<void>((resolve) => {
    if (typeof window === "undefined") return resolve();
    if (window.YT && window.YT.Player) return resolve();

    const existing = document.getElementById("yt-iframe-api");
    if (existing) {
      const tick = () => {
        if (window.YT && window.YT.Player) return resolve();
        requestAnimationFrame(tick);
      };
      tick();
      return;
    }

    const tag = document.createElement("script");
    tag.id = "yt-iframe-api";
    tag.src = "https://www.youtube.com/iframe_api";
    document.body.appendChild(tag);

    window.onYouTubeIframeAPIReady = () => resolve();
  });
}

export default function HoverVideoPreview({
  items,
  aspectClassName = "aspect-video",
}: {
  items: VideoItem[];
  aspectClassName?: string;
}) {
  const timerRef = useRef<number | null>(null);

  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<VideoItem | null>(null);
  const [openMode, setOpenMode] = useState<OpenMode>("hover");
  const [shouldMute, setShouldMute] = useState(true);

  const playerRef = useRef<any>(null);
  const hostId = useMemo(() => `yt-host-${Math.random().toString(36).slice(2)}`, []);

  const destroyPlayer = () => {
    try {
      if (playerRef.current?.destroy) playerRef.current.destroy();
    } catch {}
    playerRef.current = null;
  };

  // ESC 닫기
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setActive(null);
        destroyPlayer();
      }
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
              if (shouldMute) event.target.mute();
              else event.target.unMute();
              event.target.playVideo();
            } catch {}
          },
        },
      });
    };

    start();

    return () => {
      cancelled = true;
      destroyPlayer();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, active?.youtubeId, shouldMute]);

  const clearTimer = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = null;
  };

  const onEnter = (v: VideoItem) => {
    clearTimer();
    setOpenMode("hover");
    timerRef.current = window.setTimeout(() => {
      setShouldMute(true);
      setActive(v);
      setOpen(true);
    }, 2000);
  };

  const onLeave = () => clearTimer();

  const onClick = (v: VideoItem) => {
    clearTimer();
    setOpenMode("click");
    setShouldMute(false);
    setActive(v);
    setOpen(true);
  };

  return (
    <>
      {/* Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((v) => (
          <button
            key={v.youtubeId}
            type="button"
            onMouseEnter={() => onEnter(v)}
            onMouseLeave={onLeave}
            onClick={() => onClick(v)}
            className="group overflow-hidden rounded-2xl border border-neutral-200 bg-white text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
          >
            <div
              className={`${aspectClassName} w-full bg-neutral-200`}
              style={{
                backgroundImage: `url(${v.thumbnail})`,
                backgroundSize: "cover",
                backgroundPosition: "center",
              }}
            />
            <div className="p-4">
              <div className="line-clamp-2 text-sm font-semibold text-neutral-900">
                {v.title}
              </div>
              <div className="mt-2 text-xs text-neutral-500">{v.channel}</div>
            </div>
          </button>
        ))}
      </div>

      {/* Modal */}
      {open && active && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-4xl overflow-hidden rounded-2xl bg-black shadow-xl">
            <div className="flex items-center justify-between bg-neutral-900 px-4 py-3">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-white">{active.title}</div>
                <div className="truncate text-xs text-white/70">{active.channel}</div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setActive(null);
                  destroyPlayer();
                }}
                className="rounded-md bg-white/10 px-3 py-1.5 text-sm text-white hover:bg-white/15"
              >
                닫기
              </button>
            </div>

            <div className="bg-black">
              <div className="aspect-video w-full">
                <div id={hostId} className="h-full w-full" />
              </div>

              {openMode === "hover" && (
                <div className="flex items-center justify-between gap-2 bg-neutral-900 px-4 py-3">
                  <div className="text-xs text-white/70">
                    미리보기는 음소거로 재생돼요. 클릭 재생을 원하면 카드 클릭으로 열어주세요.
                  </div>
                  <button
                    type="button"
                    onClick={() => setShouldMute((v) => !v)}
                    className="rounded-md bg-white/10 px-3 py-1.5 text-xs text-white hover:bg-white/15"
                  >
                    {shouldMute ? "음소거 해제" : "음소거"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
