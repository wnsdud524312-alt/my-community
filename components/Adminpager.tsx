// components/Adminpager.tsx
"use client";

import { useMemo, useState } from "react";

type PageItem = number | "...";

function buildItems(page: number, pageCount: number, windowSize = 2): PageItem[] {
  const items: PageItem[] = [];

  const start = Math.max(1, page - windowSize);
  const end = Math.min(pageCount, page + windowSize);

  const pushRange = (a: number, b: number) => {
    for (let i = a; i <= b; i++) items.push(i);
  };

  if (pageCount <= 1) return [1];

  items.push(1);

  if (start > 2) items.push("...");

  pushRange(Math.max(2, start), Math.min(pageCount - 1, end));

  if (end < pageCount - 1) items.push("...");

  if (pageCount > 1) items.push(pageCount);

  // 중복 제거
  const dedup: PageItem[] = [];
  for (const it of items) {
    if (dedup.length === 0 || dedup[dedup.length - 1] !== it) dedup.push(it);
  }
  return dedup;
}

export default function Adminpager(props: {
  page: number;
  pageCount?: number; // 모르면 마지막 페이지 표시 불가
  canNext?: boolean; // pageCount 없을 때 다음 가능 여부
  disabled?: boolean;
  showPrevNext?: boolean; // 기본 true. false면 숫자/점프만 표시
  onChange: (nextPage: number) => void;
}) {
  const { page, pageCount, canNext, disabled, showPrevNext = true, onChange } = props;

  const [jump, setJump] = useState("");

  const items = useMemo(() => {
    if (!pageCount) {
      // 마지막 페이지 모름: 현재 주변 + 점프 입력으로 이동
      const a = Math.max(1, page - 2);
      const b = page + 2;
      const arr: PageItem[] = [];
      for (let i = a; i <= b; i++) arr.push(i);
      if (a > 1) arr.unshift("...");
      if (a > 1) arr.unshift(1);
      arr.push("...");
      return arr;
    }
    return buildItems(page, pageCount, 2);
  }, [page, pageCount]);

  const canPrev = page > 1;
  const nextAllowed = pageCount ? page < pageCount : canNext ?? true;

  const go = (raw: string) => {
    const n = Number(raw);
    if (!Number.isFinite(n)) return;

    let next = Math.max(1, Math.floor(n));
    if (pageCount) next = Math.min(pageCount, next);

    if (next === page) return;
    onChange(next);
  };

  return (
    <div className="flex flex-col items-center gap-2 py-2">
      <div className="flex flex-wrap items-center justify-center gap-1">
        {showPrevNext && (
          <button
            className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50 disabled:opacity-50"
            disabled={disabled || !canPrev}
            onClick={() => onChange(Math.max(1, page - 1))}
          >
            이전
          </button>
        )}

        {items.map((it, idx) => {
          if (it === "...") {
            return (
              <span key={`dots-${idx}`} className="px-2 text-sm text-neutral-400">
                …
              </span>
            );
          }
          const n = it;
          const active = n === page;
          return (
            <button
              key={`p-${n}`}
              className={[
                "rounded-lg border px-3 py-2 text-sm",
                active
                  ? "border-neutral-900 bg-neutral-900 text-white"
                  : "border-neutral-200 bg-white hover:bg-neutral-50",
                disabled ? "opacity-50" : "",
              ].join(" ")}
              disabled={disabled}
              onClick={() => onChange(n)}
              aria-current={active ? "page" : undefined}
            >
              {n}
            </button>
          );
        })}

        {showPrevNext && (
          <button
            className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50 disabled:opacity-50"
            disabled={disabled || !nextAllowed}
            onClick={() => {
              if (pageCount) onChange(Math.min(pageCount, page + 1));
              else onChange(page + 1);
            }}
          >
            다음
          </button>
        )}
      </div>

      <div className="flex items-center gap-2">
        <div className="text-sm text-neutral-600">
          페이지 {page}
          {pageCount ? ` / ${pageCount}` : ""}
        </div>

        <div className="flex items-center gap-1">
          <input
            className="w-20 rounded-lg border border-neutral-200 bg-white px-2 py-1 text-sm"
            placeholder="이동"
            value={jump}
            onChange={(e) => setJump(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") go(jump);
            }}
            inputMode="numeric"
          />
          <button
            className="rounded-lg border border-neutral-200 bg-white px-2 py-1 text-sm hover:bg-neutral-50 disabled:opacity-50"
            disabled={disabled || !jump.trim()}
            onClick={() => go(jump)}
          >
            이동
          </button>
        </div>
      </div>
    </div>
  );
}
