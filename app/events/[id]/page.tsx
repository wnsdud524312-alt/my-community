// app/events/[id]/page.tsx
"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";

import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import TextAlign from "@tiptap/extension-text-align";
import Color from "@tiptap/extension-color";
import { TextStyle } from "@tiptap/extension-text-style";
import LinkExt from "@tiptap/extension-link";
import Highlight from "@tiptap/extension-highlight";
import { Node, mergeAttributes } from "@tiptap/core";

type Status = "ongoing" | "completed";
type EventRow = {
  id: number;
  title: string;
  content: any;
  status: Status;
  created_at: string;
};

function formatDateTime(v?: string | null) {
  if (!v) return "";
  try {
    return new Date(v).toLocaleString("ko-KR");
  } catch {
    return String(v);
  }
}

function parseTiptapContent(raw: any) {
  try {
    if (!raw) return { type: "doc", content: [{ type: "paragraph" }] };
    if (typeof raw === "object") return raw;
    if (typeof raw === "string") {
      const s = raw.trim();
      if (!s) return { type: "doc", content: [{ type: "paragraph" }] };
      if (s.startsWith("{") || s.startsWith("[")) return JSON.parse(s);
      return { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: s }] }] };
    }
    return { type: "doc", content: [{ type: "paragraph" }] };
  } catch {
    return { type: "doc", content: [{ type: "paragraph" }] };
  }
}

const ImageBlock = Node.create({
  name: "imageBlock",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return { src: { default: "" }, alt: { default: "" } };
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

const YoutubeBlock = Node.create({
  name: "youtubeBlock",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return { src: { default: "" } };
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

export default function EventDetailPage() {
  const params = useParams() as { id: string };
  const eventId = Number(params.id);

  const [loading, setLoading] = useState(true);
  const [row, setRow] = useState<EventRow | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const tiptapJson = useMemo(() => parseTiptapContent((row as any)?.content), [row]);

  const reader = useEditor(
    {
      editable: false,
      immediatelyRender: false,
      extensions: [
        StarterKit,
        Underline,
        TextStyle,
        Color,
        Highlight,
        LinkExt.configure({ openOnClick: true }),
        TextAlign.configure({ types: ["heading", "paragraph"] }),
        ImageBlock,
        YoutubeBlock,
      ],
      content: tiptapJson,
      editorProps: { attributes: { class: "prose max-w-none focus:outline-none" } },
    },
    [tiptapJson]
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      setLoading(true);
      setErrorMsg(null);

      const { data, error } = await supabase
        .from("events")
        .select("id,title,content,status,created_at")
        .eq("id", eventId)
        .maybeSingle();

      if (!mounted) return;

      if (error || !data) {
        setErrorMsg("이벤트를 불러오지 못했어요.");
        setRow(null);
      } else {
        setRow(data as any);
      }

      setLoading(false);
    })();

    return () => {
      mounted = false;
    };
  }, [eventId]);

  if (!Number.isFinite(eventId)) {
    return (
      <main className="mx-auto w-full max-w-6xl px-4 py-8">
        <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm text-sm text-neutral-700">
          잘못된 이벤트 번호예요.
        </div>
      </main>
    );
  }

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-6xl px-4 py-8">
        <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm text-sm text-neutral-700">
          불러오는 중…
        </div>
      </main>
    );
  }

  if (errorMsg || !row) {
    return (
      <main className="mx-auto w-full max-w-6xl px-4 py-8">
        <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm text-sm text-neutral-700">
          {errorMsg ?? "이벤트를 불러오지 못했어요."}
        </div>
        <div className="mt-4">
          <Link href="/events" className="text-sm text-neutral-700 hover:underline">
            이벤트로 돌아가기
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 space-y-6">
      <div className="mb-2 flex items-start justify-between gap-3">
        <div>
          <div className="text-xs text-neutral-500">
            <Link href="/events" className="hover:underline">
              이벤트
            </Link>{" "}
            / 상세
          </div>
          <div className="mt-1 text-2xl font-bold text-neutral-900">{row.title}</div>
          <div className="mt-1 text-xs text-neutral-500 flex items-center gap-2">
            <span>{formatDateTime(row.created_at)}</span>
            <span
              className={`rounded-full border px-2 py-0.5 text-[11px] ${
                row.status === "ongoing"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-neutral-200 bg-neutral-50 text-neutral-700"
              }`}
            >
              {row.status === "ongoing" ? "진행중" : "진행완료"}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/event-posts/write"
            className="rounded-md bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-800"
          >
            신청글 작성
          </Link>
          <Link
            href="/event-posts"
            className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
          >
            신청글 목록
          </Link>
        </div>
      </div>

      <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
        <div className="prose max-w-none">{reader ? <EditorContent editor={reader} /> : null}</div>
      </section>
    </main>
  );
}
