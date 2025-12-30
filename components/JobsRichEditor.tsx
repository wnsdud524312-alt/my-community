"use client";

import { useMemo, useState } from "react";

export type TextAlign = "left" | "center" | "right";
export type FontFamilyKey = "system" | "serif" | "mono";

export type ParagraphStyle = {
  align?: TextAlign;              // left/center/right
  font?: FontFamilyKey;           // system/serif/mono
  sizePx?: number;                // 12~28 같은 px 단위
  color?: string;                 // #000000
  background?: string;            // #ffffff (투명하게 하고 싶으면 빈 문자열)
};

export type JobsBlock =
  | { id: string; type: "paragraph"; text: string; style?: ParagraphStyle }
  | { id: string; type: "image"; url: string; widthPct: number }
  | { id: string; type: "youtube"; videoId: string; widthPct: number };

export type JobsDoc = {
  version: 1;
  blocks: JobsBlock[];
};

export function newDoc(): JobsDoc {
  return {
    version: 1,
    blocks: [{ id: crypto.randomUUID(), type: "paragraph", text: "", style: { align: "left", font: "system", sizePx: 14, color: "#111111", background: "" } }],
  };
}

export function serializeDoc(doc: JobsDoc) {
  return JSON.stringify(doc);
}

export function tryParseDoc(content: string | null | undefined): JobsDoc | null {
  if (!content) return null;
  try {
    const obj = JSON.parse(content);
    if (obj?.version === 1 && Array.isArray(obj.blocks)) return obj as JobsDoc;
    return null;
  } catch {
    return null;
  }
}

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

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
    }
    return null;
  } catch {
    return null;
  }
}

function fontFamilyFromKey(key?: FontFamilyKey) {
  if (key === "serif") return `ui-serif, Georgia, Cambria, "Times New Roman", Times, serif`;
  if (key === "mono") return `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
  return `ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, "Noto Sans KR", Arial, "Apple SD Gothic Neo", sans-serif`;
}

function styleToCss(style?: ParagraphStyle): React.CSSProperties {
  const s = style ?? {};
  return {
    textAlign: s.align ?? "left",
    fontFamily: fontFamilyFromKey(s.font ?? "system"),
    fontSize: `${clamp(Number(s.sizePx ?? 14), 12, 28)}px`,
    color: s.color ?? "#111111",
    backgroundColor: s.background && s.background.trim() ? s.background : "transparent",
    padding: s.background && s.background.trim() ? "10px 12px" : undefined,
    borderRadius: s.background && s.background.trim() ? "12px" : undefined,
    lineHeight: 1.6,
  };
}

export default function JobsRichEditor({
  doc,
  setDoc,
  onInsertImage,
  onInsertYouTube,
  uploading,
}: {
  doc: JobsDoc;
  setDoc: (next: JobsDoc) => void;
  onInsertImage: () => void;
  onInsertYouTube: () => void;
  uploading: boolean;
}) {
  const [activeTextId, setActiveTextId] = useState<string | null>(null);

  const blocks = doc.blocks;

  const activeParagraph = useMemo(() => {
    if (!activeTextId) return null;
    const b = doc.blocks.find((x) => x.id === activeTextId);
    if (!b || b.type !== "paragraph") return null;
    return b;
  }, [activeTextId, doc.blocks]);

  const updateBlock = (id: string, patch: Partial<JobsBlock>) => {
    setDoc({
      ...doc,
      blocks: doc.blocks.map((b) => (b.id === id ? ({ ...b, ...patch } as any) : b)),
    });
  };

  const updateParagraphStyle = (id: string, patch: Partial<ParagraphStyle>) => {
    setDoc({
      ...doc,
      blocks: doc.blocks.map((b) => {
        if (b.id !== id) return b;
        if (b.type !== "paragraph") return b;
        return {
          ...b,
          style: { ...(b.style ?? {}), ...patch },
        };
      }),
    });
  };

  const addParagraphAfter = (afterId?: string) => {
    const newBlock: JobsBlock = {
      id: crypto.randomUUID(),
      type: "paragraph",
      text: "",
      style: { align: "left", font: "system", sizePx: 14, color: "#111111", background: "" },
    };

    const idx = afterId ? doc.blocks.findIndex((b) => b.id === afterId) : doc.blocks.length - 1;
    const next = [...doc.blocks];
    next.splice(idx + 1, 0, newBlock);
    setDoc({ ...doc, blocks: next });
    setActiveTextId(newBlock.id);
  };

  const removeBlock = (id: string) => {
    const next = doc.blocks.filter((b) => b.id !== id);
    setDoc({ ...doc, blocks: next.length ? next : newDoc().blocks });
    if (activeTextId === id) setActiveTextId(null);
  };

  const move = (id: string, dir: -1 | 1) => {
    const idx = doc.blocks.findIndex((b) => b.id === id);
    if (idx < 0) return;
    const to = idx + dir;
    if (to < 0 || to >= doc.blocks.length) return;
    const next = [...doc.blocks];
    const [picked] = next.splice(idx, 1);
    next.splice(to, 0, picked);
    setDoc({ ...doc, blocks: next });
  };

  const onAddYouTube = () => {
    const url = prompt("유튜브 링크를 붙여넣어줘요");
    if (!url) return;

    const vid = extractYouTubeId(url.trim());
    if (!vid) {
      alert("유튜브 링크 형식이 올바르지 않아요. (youtube.com 또는 youtu.be)");
      return;
    }

    const next: JobsBlock = { id: crypto.randomUUID(), type: "youtube", videoId: vid, widthPct: 100 };
    setDoc({
      ...doc,
      blocks: [
        ...doc.blocks,
        next,
        {
          id: crypto.randomUUID(),
          type: "paragraph",
          text: "",
          style: { align: "left", font: "system", sizePx: 14, color: "#111111", background: "" },
        },
      ],
    });
  };

  return (
    <div className="space-y-4">
      {/* 상단 툴바 */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={onInsertImage}
          disabled={uploading}
          className="rounded-lg border border-neutral-300 px-3 py-2 text-sm hover:bg-neutral-50 disabled:opacity-60"
        >
          이미지 추가
        </button>

        <button
          onClick={() => (onInsertYouTube ? onInsertYouTube() : onAddYouTube())}
          disabled={uploading}
          className="rounded-lg border border-neutral-300 px-3 py-2 text-sm hover:bg-neutral-50 disabled:opacity-60"
        >
          유튜브 추가
        </button>

        <button
          onClick={() => addParagraphAfter()}
          className="rounded-lg border border-neutral-300 px-3 py-2 text-sm hover:bg-neutral-50"
        >
          문단 추가
        </button>

        <div className="ml-auto text-xs text-neutral-500">
          텍스트 블록을 클릭하면 스타일 설정이 열려요
        </div>
      </div>

      {/* ✅ 텍스트 스타일 패널 (선택된 문단에만) */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="text-sm font-semibold">텍스트 스타일</div>
          <div className="text-xs text-neutral-500">
            {activeParagraph ? "선택된 문단에 적용" : "문단을 선택해줘요"}
          </div>
        </div>

        <div className={`mt-3 grid grid-cols-1 gap-3 md:grid-cols-12 ${!activeParagraph ? "opacity-50" : ""}`}>
          {/* 정렬 */}
          <div className="md:col-span-3">
            <div className="text-xs text-neutral-600 mb-1">정렬</div>
            <div className="flex gap-2">
              {(["left", "center", "right"] as TextAlign[]).map((a) => (
                <button
                  key={a}
                  disabled={!activeParagraph}
                  onClick={() => updateParagraphStyle(activeParagraph!.id, { align: a })}
                  className={`rounded-lg border px-3 py-2 text-sm hover:bg-neutral-50 disabled:cursor-not-allowed ${
                    (activeParagraph?.style?.align ?? "left") === a ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300"
                  }`}
                >
                  {a === "left" ? "왼쪽" : a === "center" ? "가운데" : "오른쪽"}
                </button>
              ))}
            </div>
          </div>

          {/* 폰트 */}
          <div className="md:col-span-3">
            <div className="text-xs text-neutral-600 mb-1">폰트</div>
            <select
              disabled={!activeParagraph}
              value={activeParagraph?.style?.font ?? "system"}
              onChange={(e) => updateParagraphStyle(activeParagraph!.id, { font: e.target.value as FontFamilyKey })}
              className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-400 disabled:bg-neutral-100"
            >
              <option value="system">기본(산세리프)</option>
              <option value="serif">세리프</option>
              <option value="mono">고정폭(코드)</option>
            </select>
          </div>

          {/* 글자 크기 */}
          <div className="md:col-span-3">
            <div className="text-xs text-neutral-600 mb-1">글자 크기</div>
            <div className="flex items-center gap-3">
              <input
                disabled={!activeParagraph}
                type="range"
                min={12}
                max={28}
                step={1}
                value={clamp(Number(activeParagraph?.style?.sizePx ?? 14), 12, 28)}
                onChange={(e) => updateParagraphStyle(activeParagraph!.id, { sizePx: Number(e.target.value) })}
                className="w-full"
              />
              <div className="w-10 text-right text-xs text-neutral-600">
                {clamp(Number(activeParagraph?.style?.sizePx ?? 14), 12, 28)}px
              </div>
            </div>
          </div>

          {/* 글자색 / 배경색 */}
          <div className="md:col-span-3">
            <div className="text-xs text-neutral-600 mb-1">색상</div>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <div className="text-xs text-neutral-600">글자</div>
                <input
                  disabled={!activeParagraph}
                  type="color"
                  value={activeParagraph?.style?.color ?? "#111111"}
                  onChange={(e) => updateParagraphStyle(activeParagraph!.id, { color: e.target.value })}
                  className="h-9 w-12 rounded-md border border-neutral-200 bg-white"
                />
              </div>

              <div className="flex items-center gap-2">
                <div className="text-xs text-neutral-600">배경</div>
                <input
                  disabled={!activeParagraph}
                  type="color"
                  value={activeParagraph?.style?.background?.trim() ? (activeParagraph!.style!.background as string) : "#ffffff"}
                  onChange={(e) => updateParagraphStyle(activeParagraph!.id, { background: e.target.value })}
                  className="h-9 w-12 rounded-md border border-neutral-200 bg-white"
                />
                <button
                  disabled={!activeParagraph}
                  onClick={() => updateParagraphStyle(activeParagraph!.id, { background: "" })}
                  className="rounded-lg border border-neutral-300 px-2 py-2 text-xs hover:bg-neutral-50 disabled:bg-neutral-100"
                >
                  배경없음
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 블록 리스트 */}
      <div className="space-y-3">
        {blocks.map((b) => (
          <div key={b.id} className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm">
            {/* 블록 공통 헤더 */}
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="text-sm font-semibold">
                {b.type === "paragraph" ? "텍스트" : b.type === "image" ? "이미지" : "유튜브"}
                {b.type === "paragraph" && activeTextId === b.id && (
                  <span className="ml-2 rounded-full bg-neutral-900 px-2 py-0.5 text-[11px] text-white">선택됨</span>
                )}
              </div>

              <div className="flex items-center gap-1">
                <button
                  onClick={() => move(b.id, -1)}
                  className="rounded-lg border border-neutral-200 px-2 py-1 text-xs hover:bg-neutral-50"
                >
                  ↑
                </button>
                <button
                  onClick={() => move(b.id, 1)}
                  className="rounded-lg border border-neutral-200 px-2 py-1 text-xs hover:bg-neutral-50"
                >
                  ↓
                </button>
                <button
                  onClick={() => addParagraphAfter(b.id)}
                  className="rounded-lg border border-neutral-200 px-2 py-1 text-xs hover:bg-neutral-50"
                >
                  +문단
                </button>
                <button
                  onClick={() => removeBlock(b.id)}
                  className="rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-xs text-red-700 hover:bg-red-100"
                >
                  삭제
                </button>
              </div>
            </div>

            {/* 텍스트 블록 */}
            {b.type === "paragraph" && (
              <div>
                <textarea
                  value={b.text}
                  onFocus={() => setActiveTextId(b.id)}
                  onClick={() => setActiveTextId(b.id)}
                  onChange={(e) => updateBlock(b.id, { text: e.target.value } as any)}
                  placeholder="여기에 글을 작성해줘요…"
                  className="min-h-[120px] w-full rounded-xl border border-neutral-200 px-4 py-3 text-sm outline-none focus:border-neutral-400"
                />

                {/* 미리보기 */}
                <div className="mt-3 rounded-xl border border-neutral-200 bg-neutral-50 p-4">
                  <div className="text-xs text-neutral-500 mb-2">미리보기</div>
                  <div style={styleToCss(b.style)} className="whitespace-pre-wrap">
                    {b.text || "텍스트를 입력하면 여기서 스타일이 적용된 미리보기로 보여요"}
                  </div>
                </div>
              </div>
            )}

            {/* 이미지 블록 */}
            {b.type === "image" && (
              <div className="space-y-3">
                <div className="text-xs text-neutral-500 break-all">{b.url}</div>

                <div className="flex items-center gap-3">
                  <div className="text-xs text-neutral-600">크기</div>
                  <input
                    type="range"
                    min={30}
                    max={100}
                    step={5}
                    value={clamp(b.widthPct, 30, 100)}
                    onChange={(e) => updateBlock(b.id, { widthPct: Number(e.target.value) } as any)}
                    className="w-full"
                  />
                  <div className="w-10 text-right text-xs text-neutral-600">{b.widthPct}%</div>
                </div>

                <div className="flex justify-center">
                  <div style={{ width: `${clamp(b.widthPct, 30, 100)}%` }} className="overflow-hidden rounded-2xl border">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={b.url} alt="uploaded" className="h-auto w-full object-cover" />
                  </div>
                </div>
              </div>
            )}

            {/* 유튜브 블록 */}
            {b.type === "youtube" && (
              <div className="space-y-3">
                <div className="text-xs text-neutral-500">videoId: {b.videoId}</div>

                <div className="flex items-center gap-3">
                  <div className="text-xs text-neutral-600">크기</div>
                  <input
                    type="range"
                    min={40}
                    max={100}
                    step={5}
                    value={clamp(b.widthPct, 40, 100)}
                    onChange={(e) => updateBlock(b.id, { widthPct: Number(e.target.value) } as any)}
                    className="w-full"
                  />
                  <div className="w-10 text-right text-xs text-neutral-600">{b.widthPct}%</div>
                </div>

                <div className="flex justify-center">
                  <div style={{ width: `${clamp(b.widthPct, 40, 100)}%` }} className="overflow-hidden rounded-2xl border border-neutral-200">
                    <div className="aspect-video">
                      <iframe
                        className="h-full w-full"
                        src={`https://www.youtube.com/embed/${b.videoId}`}
                        title="YouTube"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="text-xs text-neutral-500">
        정렬/폰트/크기/색상은 <b>문단(텍스트) 블록 단위</b>로 적용돼요.
      </div>
    </div>
  );
}
