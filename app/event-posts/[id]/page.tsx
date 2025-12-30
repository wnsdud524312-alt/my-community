// app/event-posts/[id]/page.tsx
"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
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

type PostRow = { id: number; event_id: number; author_id: string; content: any; created_at: string };
type EventRow = { id: number; title: string; status: "ongoing" | "completed" };
type ProfileRow = { id: string; nickname_full: string | null };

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
      return {
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: s }] }],
      };
    }
    return { type: "doc", content: [{ type: "paragraph" }] };
  } catch {
    return { type: "doc", content: [{ type: "paragraph" }] };
  }
}

/** 본문 내 이미지 노드 */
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
      mergeAttributes(HTMLAttributes, { "data-type": "imageBlock", class: "w-full rounded-xl border border-neutral-200" }),
    ];
  },
});

/** 본문 내 유튜브 노드 */
const YoutubeBlock = Node.create({
  name: "youtubeBlock",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return { src: { default: "" } }; // embed url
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

export default function EventPostDetailPage() {
  const router = useRouter();
  const params = useParams() as { id: string };
  const postId = Number(params.id);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [post, setPost] = useState<PostRow | null>(null);
  const [event, setEvent] = useState<EventRow | null>(null);

  const [authorProfile, setAuthorProfile] = useState<ProfileRow | null>(null);

  const [sessionUserId, setSessionUserId] = useState<string | null>(null);

  const tiptapJson = useMemo(() => parseTiptapContent((post as any)?.content), [post]);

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

      const { data: u } = await supabase.auth.getUser();
      if (!mounted) return;
      setSessionUserId(u?.user?.id ?? null);

      // RLS: 골드 또는 작성자만 select 가능
      const { data: p, error: pErr } = await supabase
        .from("event_posts")
        .select("id,event_id,author_id,content,created_at")
        .eq("id", postId)
        .maybeSingle();

      if (!mounted) return;
      if (pErr || !p) {
        setErrorMsg("게시글을 불러오지 못했어요. (권한이 없을 수도 있어요)");
        setLoading(false);
        return;
      }
      setPost(p as any);

      // 작성자 프로필 (상세 접근 가능한 사람만 여기까지 도달)
      if (p.author_id) {
        const { data: prof, error: profErr } = await supabase
          .from("profiles")
          .select("id,nickname_full")
          .eq("id", p.author_id)
          .maybeSingle();

        if (!mounted) return;
        if (profErr) {
          console.error("event-post author profile fetch error:", profErr);
          setAuthorProfile(null);
        } else {
          setAuthorProfile((prof ?? null) as any);
        }
      } else {
        setAuthorProfile(null);
      }

      const { data: e } = await supabase
        .from("events")
        .select("id,title,status")
        .eq("id", (p as any).event_id)
        .maybeSingle();
      if (!mounted) return;
      setEvent((e ?? null) as any);

      setLoading(false);
    })();

    return () => {
      mounted = false;
    };
  }, [postId]);

  async function removePost() {
    if (!sessionUserId) return;
    if (post?.author_id !== sessionUserId) return;

    const ok = confirm("정말 삭제할까요?");
    if (!ok) return;

    const { error } = await supabase.from("event_posts").delete().eq("id", postId);
    if (error) return alert("삭제에 실패했어요.");
    router.replace("/event-posts");
  }

  if (!Number.isFinite(postId)) {
    return (
      <main className="mx-auto w-full max-w-6xl px-4 py-8">
        <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm text-sm text-neutral-700">
          잘못된 게시글 번호예요.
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

  if (errorMsg || !post) {
    return (
      <main className="mx-auto w-full max-w-6xl px-4 py-8">
        <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm text-sm text-neutral-700">
          {errorMsg ?? "게시글을 불러오지 못했어요."}
        </div>
        <div className="mt-4">
          <Link href="/event-posts" className="text-sm text-neutral-700 hover:underline">
            신청글 목록으로 돌아가기
          </Link>
        </div>
      </main>
    );
  }

  const isAuthor = !!sessionUserId && post.author_id === sessionUserId;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8">
      {/* 상단 */}
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <div className="text-xs text-neutral-500">
            <Link href="/event-posts" className="hover:underline">
              이벤트 신청글
            </Link>{" "}
            / 상세
          </div>

          <div className="mt-1 text-2xl font-bold text-neutral-900">비밀 게시글 입니다.</div>

          <div className="mt-1 text-xs text-neutral-500">
            {formatDateTime(post.created_at)}
            <span className="mx-2">·</span>
            <span className="font-medium text-neutral-700">{event?.title ?? `이벤트#${post.event_id}`}</span>
            {authorProfile ? (
              <>
                <span className="mx-2">·</span>
                <span className="text-neutral-600">
                  작성자:{" "}
                  <span className="font-semibold text-neutral-800">{authorProfile.nickname_full ?? "알수없음"}</span>
                </span>
              </>
            ) : null}
            {event?.status ? (
              <>
                <span className="mx-2">·</span>
                <span
                  className={`rounded-full border px-2 py-0.5 ${
                    event.status === "ongoing"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-neutral-200 bg-neutral-50 text-neutral-700"
                  }`}
                >
                  {event.status === "ongoing" ? "진행중" : "진행완료"}
                </span>
              </>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isAuthor ? (
            <>
              <Link
                href={`/event-posts/${postId}/edit`}
                className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
              >
                수정
              </Link>
              <button
                type="button"
                onClick={removePost}
                className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm text-red-600 hover:bg-neutral-50"
              >
                삭제
              </button>
            </>
          ) : null}
        </div>
      </div>

      {/* 본문 */}
      <section className="space-y-4">
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
          <div className="prose max-w-none">{reader ? <EditorContent editor={reader} /> : null}</div>
        </div>

        <div className="flex justify-between">
          <Link href="/event-posts" className="text-sm text-neutral-700 hover:underline">
            목록으로
          </Link>

          {isAuthor ? (
            <Link href={`/event-posts/${postId}/edit`} className="text-sm text-neutral-700 hover:underline">
              수정하기
            </Link>
          ) : null}
        </div>
      </section>
    </main>
  );
}
