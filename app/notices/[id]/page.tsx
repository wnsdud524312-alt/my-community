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

const COMMUNITY_GROUP_KEY = "notices";
const NOTICE_SLUG = "notices";

type Noticeboard = {
  id: number;
  slug: string;
  name: string;
  group_key: string;
  is_active: boolean;
  sort_order: number;
  created_at?: string | null;
};

type PostRow = {
  id: number;
  noticeboard_id: number;
  title: string;
  content: any;
  author_id: string | null;
  created_at: string;

  is_removed_by_admin?: boolean | null;
  is_hidden_by_reports?: boolean | null;

  is_pinned?: boolean | null;
  pinned_at?: string | null;
};

type ProfileRow = { id: string; nickname_full: string | null };

function formatDateTime(v?: string | null) {
  if (!v) return "";
  try {
    return new Date(v).toLocaleString("ko-KR");
  } catch {
    return v;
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

/** ✅ 본문 내 이미지 노드 (JobsTiptapEditor에서 삽입한 것과 동일) */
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

/** ✅ 본문 내 유튜브 노드 (JobsTiptapEditor에서 삽입한 것과 동일) */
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

async function getAccessToken() {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

export default function NoticeDetailPage() {
  const router = useRouter();
  const params = useParams() as { id: string };

  const postId = Number(params.id);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [board, setBoard] = useState<Noticeboard | null>(null);
  const [post, setPost] = useState<PostRow | null>(null);

  const [profilesMap, setProfilesMap] = useState<Record<string, string>>({});

  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const postBlockedByAdmin = !!post?.is_removed_by_admin;
  const postHiddenByReports = !!post?.is_hidden_by_reports;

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

    const load = async () => {
      setLoading(true);
      setErrorMsg(null);

      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!mounted) return;
      setSessionUserId(user?.id ?? null);

      // 운영자 여부(버튼 노출용)
      try {
        const token = await getAccessToken();
        if (token) {
          const res = await fetch("/api/admin/whoami", { headers: { Authorization: `Bearer ${token}` } });
          if (!mounted) return;
          setIsAdmin(res.ok);
        } else {
          setIsAdmin(false);
        }
      } catch {
        setIsAdmin(false);
      }

      // 1) 공지사항 noticeboard 확인
      const { data: nb, error: nbErr } = await supabase
        .from("noticeboard")
        .select("id,slug,name,group_key,is_active,sort_order,created_at")
        .eq("slug", NOTICE_SLUG)
        .eq("group_key", COMMUNITY_GROUP_KEY)
        .eq("is_active", true)
        .maybeSingle();

      if (!mounted) return;

      if (nbErr || !nb) {
        setErrorMsg("공지사항 게시판을 찾지 못했어요.");
        setLoading(false);
        return;
      }

      // 2) 게시글 로드 + noticeboard_id 검증
      const { data: p, error: pErr } = await supabase
        .from("posts")
        .select(
          "id,noticeboard_id,title,content,author_id,created_at,is_removed_by_admin,is_hidden_by_reports,is_pinned,pinned_at"
        )
        .eq("id", postId)
        .eq("noticeboard_id", nb.id)
        .maybeSingle();

      if (!mounted) return;

      if (pErr || !p) {
        setErrorMsg("공지사항을 찾지 못했어요.");
        setLoading(false);
        return;
      }

      setBoard(nb as any);
      setPost(p as any);

      // 작성자 닉네임
      const ids = Array.from(new Set([p.author_id].filter((v): v is string => !!v)));
      if (ids.length > 0) {
        const { data: profs } = await supabase.from("profiles").select("id,nickname_full").in("id", ids);
        if (!mounted) return;

        const m: Record<string, string> = {};
        (profs ?? []).forEach((r: any) => (m[r.id] = r.nickname_full ?? "크리에이터#(알수없음)"));
        setProfilesMap(m);
      }

      setLoading(false);
    };

    if (!Number.isFinite(postId)) {
      setErrorMsg("잘못된 게시글 번호예요.");
      setLoading(false);
      return;
    }

    load();
    return () => {
      mounted = false;
    };
  }, [postId]);

  const isAuthor = !!sessionUserId && post?.author_id === sessionUserId;

  const removePost = async () => {
    if (!isAuthor) return;

    if (postBlockedByAdmin) {
      alert("운영자에 의해 삭제된 공지사항은 삭제할 수 없어요.");
      return;
    }

    const ok = confirm("정말 삭제할까요?");
    if (!ok) return;

    const { error } = await supabase.from("posts").delete().eq("id", postId);
    if (error) return alert("삭제에 실패했어요.");

    router.replace(`/notices`);
  };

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
          {errorMsg ?? "공지사항을 찾지 못했어요."}
        </div>
        <div className="mt-4">
          <Link href="/notices" className="text-sm text-neutral-700 hover:underline">
            공지사항으로 돌아가기
          </Link>
        </div>
      </main>
    );
  }

  const authorName = post.author_id ? profilesMap[post.author_id] ?? "크리에이터#(알수없음)" : "크리에이터#(알수없음)";

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8">
      {/* 상단 */}
      <div className="mb-5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs text-neutral-500">
            <Link href="/" className="hover:underline">
              홈
            </Link>
            <span className="mx-1">/</span>
            <Link href="/notices" className="hover:underline">
              공지사항
            </Link>
          </div>

          <div className="mt-2 flex items-center gap-2 min-w-0">
            {post.is_pinned ? (
              <span className="inline-flex items-center rounded-full border border-neutral-200 bg-white px-2 py-0.5 text-[12px]">
                📌 상단 고정
              </span>
            ) : null}
            <div className="text-2xl font-bold text-neutral-900 truncate">{post.title}</div>
          </div>

          <div className="mt-1 text-xs text-neutral-500">
            {formatDateTime(post.created_at)}
            <span className="mx-2">·</span>
            <span className="font-medium text-neutral-700">{authorName}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* 공지 작성자는 운영자니까, 운영자+작성자일 때만 수정/삭제 노출 */}
          {isAdmin && isAuthor ? (
            <>
              <Link
                href={`/notices/${postId}/edit`}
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

      {/* 숨김/삭제 배지 */}
      {postBlockedByAdmin ? (
        <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          운영자에 의해 삭제된 게시글이에요.
        </div>
      ) : postHiddenByReports ? (
        <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          신고 누적으로 임시 숨김 처리된 게시글이에요.
        </div>
      ) : null}

      {/* 본문 */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
        <div className="prose max-w-none">{reader ? <EditorContent editor={reader} /> : null}</div>
      </section>
    </main>
  );
}
