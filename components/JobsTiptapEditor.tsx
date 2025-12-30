"use client";

import React, { useMemo, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import { TextStyle } from "@tiptap/extension-text-style";
import Color from "@tiptap/extension-color";
import Highlight from "@tiptap/extension-highlight";
import TextAlign from "@tiptap/extension-text-align";
import FontFamily from "@tiptap/extension-font-family";
import { Node, mergeAttributes } from "@tiptap/core";

export type TiptapDoc = Record<string, unknown>;

type Props = {
  value: TiptapDoc | null;
  onChange: (json: TiptapDoc) => void;

  // ✅ 페이지에서 업로드 로직을 주입 (Supabase storage 업로드 -> publicUrl 반환)
  onUploadImage?: (file: File) => Promise<string | null>;
};

const DEFAULT_DOC: TiptapDoc = { type: "doc", content: [{ type: "paragraph" }] };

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
    }
    return null;
  } catch {
    return null;
  }
}

function toYoutubeEmbed(url: string) {
  const id = extractYouTubeId(url);
  return id ? `https://www.youtube.com/embed/${id}` : url;
}

/** ✅ 본문 내 이미지 노드 */
const ImageBlock = Node.create({
  name: "imageBlock",
  group: "block",
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      src: { default: "" },
      alt: { default: "" },
    };
  },

  parseHTML() {
    return [{ tag: 'img[data-type="imageBlock"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "img",
      mergeAttributes(HTMLAttributes, {
        "data-type": "imageBlock",
        class: "w-full rounded-xl border border-neutral-200",
      }),
    ];
  },
});

/** ✅ 본문 내 유튜브 노드 */
const YoutubeBlock = Node.create({
  name: "youtubeBlock",
  group: "block",
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      src: { default: "" }, // embed url
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="youtubeBlock"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    const src = (HTMLAttributes as any)?.src ?? "";
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-type": "youtubeBlock",
        class: "overflow-hidden rounded-xl border border-neutral-200",
      }),
      [
        "iframe",
        {
          src,
          class: "aspect-video w-full",
          allow: "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture",
          allowfullscreen: "true",
        },
      ],
    ];
  },
});

export default function JobsTiptapEditor({ value, onChange, onUploadImage }: Props) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);

  const safeDoc = useMemo(() => {
    const v = value as any;
    if (v && v.type === "doc" && Array.isArray(v.content)) return v;
    return DEFAULT_DOC;
  }, [value]);

  const editor = useEditor({
    extensions: [
      StarterKit,
      Underline,
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      FontFamily,
      TextAlign.configure({ types: ["heading", "paragraph"] }),

      // ✅ inline media nodes
      ImageBlock,
      YoutubeBlock,
    ],
    content: safeDoc as any,
    immediatelyRender: false,
    onUpdate({ editor }) {
      onChange(editor.getJSON() as unknown as TiptapDoc);
    },
    editorProps: {
      attributes: { class: "max-w-none min-h-[260px] focus:outline-none px-4 py-3" },
    },
  });

  // ✅ TS/런타임 모두 안전
  if (!editor) return null;

  async function insertImage(file: File) {
    // 혹시라도 future refactor로 editor null 타이밍 생겨도 안전하게
    if (!editor) return;

    if (!onUploadImage) {
      alert("이미지 업로드 함수가 연결되지 않았어요.");
      return;
    }
    setBusy(true);
    try {
      const url = await onUploadImage(file);
      if (!url) return;

      editor
        ?.chain()
        .focus()
        .insertContent({
          type: "imageBlock",
          attrs: { src: url, alt: "image" },
        })
        .run();
    } catch (e: any) {
      alert(e?.message ?? "이미지 삽입 실패");
    } finally {
      setBusy(false);
    }
  }

  function insertYoutube() {
    if (!editor) return;

    const url = prompt("유튜브 링크를 입력해 주세요");
    if (!url) return;

    const id = extractYouTubeId(url.trim());
    if (!id) return alert("유튜브 링크 형식이 올바르지 않아요.");

    const embed = toYoutubeEmbed(url.trim());

    editor
      ?.chain()
      .focus()
      .insertContent({
        type: "youtubeBlock",
        attrs: { src: embed },
      })
      .run();
  }

  return (
    <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
      {/* ✅ 툴바 */}
      <div className="flex flex-wrap items-center gap-2 border-b border-neutral-100 bg-neutral-50 p-2">
        <button
          type="button"
          onClick={() => editor?.chain().focus().toggleBold().run()}
          className="rounded-md border border-neutral-200 bg-white px-2 py-1 text-sm hover:bg-neutral-100"
        >
          굵게
        </button>

        <button
          type="button"
          onClick={() => editor?.chain().focus().toggleItalic().run()}
          className="rounded-md border border-neutral-200 bg-white px-2 py-1 text-sm hover:bg-neutral-100"
        >
          기울임
        </button>

        <button
          type="button"
          onClick={() => editor?.chain().focus().toggleUnderline().run()}
          className="rounded-md border border-neutral-200 bg-white px-2 py-1 text-sm hover:bg-neutral-100"
        >
          밑줄
        </button>

        <button
          type="button"
          onClick={() => editor?.chain().focus().setTextAlign("left").run()}
          className="rounded-md border border-neutral-200 bg-white px-2 py-1 text-sm hover:bg-neutral-100"
        >
          왼쪽
        </button>

        <button
          type="button"
          onClick={() => editor?.chain().focus().setTextAlign("center").run()}
          className="rounded-md border border-neutral-200 bg-white px-2 py-1 text-sm hover:bg-neutral-100"
        >
          가운데
        </button>

        <button
          type="button"
          onClick={() => editor?.chain().focus().setTextAlign("right").run()}
          className="rounded-md border border-neutral-200 bg-white px-2 py-1 text-sm hover:bg-neutral-100"
        >
          오른쪽
        </button>

        <label className="flex items-center gap-2 text-sm">
          글자색
          <input
            type="color"
            onChange={(e) => editor?.chain().focus().setColor(e.target.value).run()}
          />
        </label>

        <label className="flex items-center gap-2 text-sm">
          배경
          <input
            type="color"
            onChange={(e) =>
              editor?.chain().focus().toggleHighlight({ color: e.target.value }).run()
            }
          />
        </label>

        <div className="mx-1 h-5 w-px bg-neutral-200" />

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) insertImage(f);
            if (fileRef.current) fileRef.current.value = "";
          }}
        />

        <button
          type="button"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
          className="rounded-md border border-neutral-200 bg-white px-2 py-1 text-sm hover:bg-neutral-100 disabled:opacity-50"
        >
          {busy ? "처리 중…" : "+ 이미지"}
        </button>

        <button
          type="button"
          onClick={insertYoutube}
          className="rounded-md border border-neutral-200 bg-white px-2 py-1 text-sm hover:bg-neutral-100"
        >
          + 유튜브
        </button>
      </div>

      <EditorContent editor={editor} />
    </div>
  );
}
