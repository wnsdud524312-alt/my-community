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

// ✅ 추가 (본문 삽입형 이미지/유튜브 노드 렌더용)
import { Node, mergeAttributes } from "@tiptap/core";

type PostRow = {
  id: number;
  noticeboard_id: number;
  title: string;
  content: any;
  author_id: string | null;
  created_at: string;
  is_removed_by_admin?: boolean | null;
  is_hidden_by_reports?: boolean | null;
};

type CommentRow = {
  id: number;
  post_id: number;
  parent_id: number | null;
  author_id: string;
  content: string;
  created_at: string;
  is_removed_by_admin?: boolean | null;
  is_hidden_by_reports?: boolean | null;
};

type BoardBanner = {
  id: number;
  board_slug: string;
  slot: number;
  image_url: string | null;
  link_url: string | null;
  updated_at: string | null;
};

type ReportTarget = { kind: "post"; id: number } | { kind: "comment"; id: number };

const JOBS_BANNER_BOARD_SLUG = "jobs";
const JOBS_DETAIL_BANNER_SLOT = 3;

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

export default function JobsPostDetailPage() {
  const router = useRouter();
  const params = useParams() as { id: string };

  const postId = Number(params.id);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [post, setPost] = useState<PostRow | null>(null);

  const [comments, setComments] = useState<CommentRow[]>([]);
  const [profilesMap, setProfilesMap] = useState<Record<string, string>>({});

  const [sessionUserId, setSessionUserId] = useState<string | null>(null);

  // ✅ 상세 배너(1개)
  const [banner, setBanner] = useState<BoardBanner | null>(null);

  // 댓글 입력
  const [newComment, setNewComment] = useState("");
  const [replyOpenFor, setReplyOpenFor] = useState<number | null>(null);
  const [replyText, setReplyText] = useState("");

  // ✅ 답글 접기/펼치기 상태
  const [openReplies, setOpenReplies] = useState<Record<number, boolean>>({});
  const isRepliesOpen = (commentId: number) => openReplies[commentId] ?? false;
  const toggleReplies = (commentId: number, force?: boolean) => {
    setOpenReplies((prev) => ({
      ...prev,
      [commentId]: force ?? !(prev[commentId] ?? false),
    }));
  };

  // 신고 모달
  const [reportOpen, setReportOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [reportReason, setReportReason] = useState("");

  // 좋아요
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);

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

  const roots = useMemo(() => comments.filter((c) => c.parent_id === null), [comments]);

  const childrenMap = useMemo(() => {
    const m: Record<number, CommentRow[]> = {};
    comments.forEach((c) => {
      if (c.parent_id != null) {
        m[c.parent_id] = m[c.parent_id] ?? [];
        m[c.parent_id].push(c);
      }
    });
    return m;
  }, [comments]);

  // ✅ 새 댓글 카드 UI
  const renderComment = (c: CommentRow, depth: number) => {
    const author = profilesMap[c.author_id] ?? "크리에이터#(알수없음)";
    const children = childrenMap[c.id] ?? [];
    const hasReplies = children.length > 0;

    const cRemoved = !!c.is_removed_by_admin;
    const cHidden = !!c.is_hidden_by_reports;

    const visualDepth = Math.min(depth, 1);
    const isReply = visualDepth === 1;

    const open = isRepliesOpen(c.id);

    return (
      <div
        key={c.id}
        className={
          isReply
            ? "rounded-xl bg-neutral-50 p-3"
            : "rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm"
        }
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <div className="text-[12px] font-semibold text-neutral-900 truncate">{author}</div>
              <div className="text-[11px] text-neutral-500">{formatDateTime(c.created_at)}</div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setReplyOpenFor((v) => (v === c.id ? null : c.id));
                toggleReplies(c.id, true);
              }}
              className="text-[11px] text-neutral-600 hover:text-neutral-900"
            >
              답글
            </button>
            <button
              type="button"
              onClick={() => openReport({ kind: "comment", id: c.id })}
              className="text-[11px] text-neutral-600 hover:text-neutral-900"
            >
              신고
            </button>
          </div>
        </div>

        <div className="mt-2 whitespace-pre-wrap break-words text-[13px] leading-5 text-neutral-800">
          {cRemoved ? (
            <span className="text-red-600">운영자에 의해 삭제된 댓글이에요.</span>
          ) : cHidden ? (
            <span className="text-amber-700">신고 누적으로 임시 숨김 처리된 댓글이에요.</span>
          ) : (
            c.content
          )}
        </div>

        {replyOpenFor === c.id ? (
          <div className="mt-3 rounded-xl border border-neutral-200 bg-white p-3">
            <div className="flex gap-2">
              <input
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="답글을 입력해 주세요"
                className="flex-1 rounded-lg border border-neutral-200 px-3 py-2 text-[13px]"
              />
              <button
                type="button"
                onClick={() => addComment(c.id, replyText)}
                className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-[13px] hover:bg-neutral-50"
              >
                등록
              </button>
              <button
                type="button"
                onClick={() => {
                  setReplyText("");
                  setReplyOpenFor(null);
                }}
                className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-[13px] hover:bg-neutral-50"
              >
                취소
              </button>
            </div>
          </div>
        ) : null}

        {hasReplies ? (
          <div className="mt-3">
            <button
              type="button"
              onClick={() => toggleReplies(c.id)}
              className="text-[12px] text-neutral-600 hover:text-neutral-900"
            >
              {open ? `답글 ${children.length}개 접기` : `답글 ${children.length}개 보기`}
            </button>

            {open ? (
              <div className="mt-3 space-y-2 border-l border-neutral-200 pl-4">
                {children.map((child) => (
                  <div key={child.id}>{renderComment(child, depth + 1)}</div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  };

  useEffect(() => {
    let mounted = true;

    (async () => {
      setLoading(true);
      setErrorMsg(null);

      // ✅ 상세 배너 로드 (jobs / slot 3)
      const { data: b, error: bErr } = await supabase
        .from("board_banners")
        .select("id, board_slug, slot, image_url, link_url, updated_at")
        .eq("board_slug", JOBS_BANNER_BOARD_SLUG)
        .eq("slot", JOBS_DETAIL_BANNER_SLOT)
        .maybeSingle();

      if (!mounted) return;

      if (bErr) {
        console.error("jobs detail banner fetch error:", bErr);
        setBanner(null);
      } else {
        setBanner((b ?? null) as BoardBanner | null);
      }

      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!mounted) return;
      setSessionUserId(user?.id ?? null);

      // 1) 게시글 로드
      const { data: p, error: pErr } = await supabase
        .from("posts")
        .select("id,noticeboard_id,title,content,author_id,created_at,is_removed_by_admin,is_hidden_by_reports")
        .eq("id", postId)
        .maybeSingle();

      if (!mounted) return;

      if (pErr || !p) {
        setErrorMsg("게시글을 불러오지 못했어요.");
        setLoading(false);
        return;
      }

      // 2) 좋아요 상태/카운트
      const { count: likeCnt } = await supabase
        .from("post_likes")
        .select("id", { count: "exact", head: true })
        .eq("post_id", postId);
      if (!mounted) return;
      setLikeCount(likeCnt ?? 0);

      if (user?.id) {
        const { data: myLike } = await supabase
          .from("post_likes")
          .select("id")
          .eq("post_id", postId)
          .eq("user_id", user.id)
          .maybeSingle();
        if (!mounted) return;
        setLiked(!!myLike);
      } else {
        setLiked(false);
      }

      // 3) 댓글 로드
      const { data: cs, error: cErr } = await supabase
        .from("post_comments")
        .select("id,post_id,parent_id,author_id,content,created_at,is_removed_by_admin,is_hidden_by_reports")
        .eq("post_id", postId)
        .order("created_at", { ascending: true });

      if (!mounted) return;

      if (cErr) {
        setErrorMsg("댓글을 불러오지 못했어요.");
        setLoading(false);
        return;
      }

      setPost(p as any);
      setComments((cs ?? []) as any);

      // 작성자/댓글작성자 프로필 맵
      const ids = Array.from(
        new Set([p.author_id, ...(cs ?? []).map((x: any) => x.author_id)].filter((v): v is string => !!v))
      );

      if (ids.length > 0) {
        const { data: profs } = await supabase.from("profiles").select("id,nickname_full").in("id", ids);
        if (!mounted) return;

        const m: Record<string, string> = {};
        (profs ?? []).forEach((r: any) => (m[r.id] = r.nickname_full ?? "크리에이터#(알수없음)"));
        setProfilesMap(m);
      }

      setLoading(false);
    })();

    return () => {
      mounted = false;
    };
  }, [postId]);

  async function toggleLike() {
    if (!sessionUserId) return;

    if (postBlockedByAdmin || postHiddenByReports) {
      alert("숨김/삭제된 게시글에는 좋아요를 누를 수 없어요.");
      return;
    }

    if (liked) {
      const { error } = await supabase
        .from("post_likes")
        .delete()
        .eq("post_id", postId)
        .eq("user_id", sessionUserId);
      if (error) return alert("좋아요 취소 실패");
      setLiked(false);
      setLikeCount((v) => Math.max(0, v - 1));
      return;
    }

    const { error } = await supabase.from("post_likes").insert([{ post_id: postId, user_id: sessionUserId }]);
    if (error) return alert("좋아요 실패");
    setLiked(true);
    setLikeCount((v) => v + 1);
  }

  async function addComment(parentId: number | null, text: string) {
    if (!sessionUserId) return;
    const t = text.trim();
    if (!t) return;

    if (postBlockedByAdmin || postHiddenByReports) {
      alert("숨김/삭제된 게시글에는 댓글을 작성할 수 없어요.");
      return;
    }

    const { data, error } = await supabase
      .from("post_comments")
      .insert([{ post_id: postId, author_id: sessionUserId, parent_id: parentId, content: t }])
      .select("id, post_id, author_id, parent_id, content, created_at, is_removed_by_admin, is_hidden_by_reports")
      .maybeSingle();

    if (error || !data) return alert("댓글 등록 실패");

    const newRow = data as CommentRow;
    setComments((prev) => [...prev, newRow]);

    if (!profilesMap[sessionUserId]) {
      const { data: prof } = await supabase
        .from("profiles")
        .select("nickname_full")
        .eq("id", sessionUserId)
        .maybeSingle();
      setProfilesMap((m) => ({ ...m, [sessionUserId]: (prof as any)?.nickname_full ?? "크리에이터#(알수없음)" }));
    }

    if (parentId == null) setNewComment("");
    else {
      setReplyText("");
      setReplyOpenFor(null);
      toggleReplies(parentId, true);
    }
  }

  function openReport(target: ReportTarget) {
    setReportTarget(target);
    setReportReason("");
    setReportOpen(true);
  }

  async function submitReport() {
    if (!reportTarget) return;
    const reason = reportReason.trim();
    if (!reason) return alert("신고 사유를 입력해 주세요.");

    const res = await fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: reportTarget.kind, id: reportTarget.id, reason }),
    });

    const json = await res.json().catch(() => null);
    if (!res.ok) return alert(json?.error ?? "신고 실패");

    setReportOpen(false);
    setReportTarget(null);
    setReportReason("");
    alert("신고가 접수되었어요.");
  }

  async function removePost() {
    if (!sessionUserId) return;
    if (post?.author_id !== sessionUserId) return;

    if (postBlockedByAdmin) {
      alert("운영자에 의해 삭제된 게시글은 삭제할 수 없어요.");
      return;
    }

    const ok = confirm("정말 삭제할까요?");
    if (!ok) return;

    const { error } = await supabase.from("posts").delete().eq("id", postId);
    if (error) return alert("삭제에 실패했어요.");

    router.replace("/boards/jobs");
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
          <Link href="/boards/jobs" className="text-sm text-neutral-700 hover:underline">
            구인구직으로 돌아가기
          </Link>
        </div>
      </main>
    );
  }

  const isAuthor = !!sessionUserId && post.author_id === sessionUserId;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8">
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <div className="text-xs text-neutral-500">
            <Link href="/boards/jobs" className="hover:underline">
              구인구직
            </Link>{" "}
            / 상세
          </div>

          <div className="mt-1 text-2xl font-bold text-neutral-900">{post.title}</div>
          <div className="mt-1 text-xs text-neutral-500">
            {formatDateTime(post.created_at)}
            <span className="mx-2">·</span>
            <span className="font-medium text-neutral-700">
              {post.author_id ? profilesMap[post.author_id] ?? "크리에이터#(알수없음)" : "크리에이터#(알수없음)"}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleLike}
            className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
          >
            {liked ? "좋아요 취소" : "좋아요"} {likeCount}
          </button>

          <button
            type="button"
            onClick={() => openReport({ kind: "post", id: postId })}
            className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
          >
            신고
          </button>

          {isAuthor ? (
            <>
              <Link
                href={`/boards/jobs/${postId}/edit`}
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

      {postBlockedByAdmin ? (
        <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          운영자에 의해 삭제된 게시글이에요.
        </div>
      ) : postHiddenByReports ? (
        <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          신고 누적으로 임시 숨김 처리된 게시글이에요.
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
        <section className="md:col-span-8 space-y-4">
          <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
            <div className="prose max-w-none">{reader ? <EditorContent editor={reader} /> : null}</div>
          </div>

          <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
            <div className="text-lg font-semibold">댓글</div>

            <div className="mt-3 flex gap-2">
              <input
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder="댓글을 입력해 주세요"
                className="flex-1 rounded-xl border border-neutral-200 px-3 py-2 text-[13px]"
              />
              <button
                type="button"
                onClick={() => addComment(null, newComment)}
                className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-[13px] hover:bg-neutral-50"
              >
                등록
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {comments.length === 0 ? (
                <div className="text-[13px] text-neutral-500">아직 댓글이 없어요.</div>
              ) : (
                roots.map((c) => renderComment(c, 0))
              )}
            </div>
          </div>
        </section>

        <aside className="md:col-span-4">
          <div className="sticky top-6 space-y-4">
            <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm">
              <div className="text-sm font-semibold">배너 광고</div>

              {banner?.image_url ? (
                <Link
                  href={banner.link_url ?? "#"}
                  className="mt-3 block overflow-hidden rounded-xl border border-neutral-200 bg-white hover:opacity-95"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={banner.image_url ?? ""} alt="jobs-detail-banner" className="h-[220px] w-full object-cover" />
                </Link>
              ) : (
                <div className="mt-3 flex h-[220px] items-center justify-center rounded-xl bg-neutral-100 text-sm text-neutral-500">
                  등록된 배너가 없어요. (jobs / slot 3)
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>

      {reportOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-lg">
            <div className="text-lg font-semibold">신고</div>
            <div className="mt-2 text-sm text-neutral-600">사유를 입력해 주세요.</div>

            <textarea
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="mt-3 h-28 w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm"
            />

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setReportOpen(false);
                  setReportTarget(null);
                  setReportReason("");
                }}
                className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
              >
                취소
              </button>
              <button
                type="button"
                onClick={submitReport}
                className="rounded-md bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-800"
              >
                신고하기
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
