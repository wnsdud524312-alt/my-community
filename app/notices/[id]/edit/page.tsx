"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";

import { supabase } from "@/lib/supabaseClient";
import JobsTiptapEditor from "@/components/JobsTiptapEditor";

const COMMUNITY_GROUP_KEY = "notices";
const NOTICE_SLUG = "notices";

type TiptapDoc = Record<string, any>;
type NoticeboardRow = { id: number; slug: string; name: string; group_key: string; is_active: boolean };

type PostRow = {
  id: number;
  noticeboard_id: number;
  title: string;
  content: any;
  author_id: string | null;
  created_at: string;

  is_pinned?: boolean | null;
  pinned_at?: string | null;

  is_removed_by_admin?: boolean | null;
  is_hidden_by_reports?: boolean | null;
};

const DEFAULT_DOC: TiptapDoc = { type: "doc", content: [{ type: "paragraph" }] };

function safeDoc(value: any): TiptapDoc {
  if (value && typeof value === "object" && value.type === "doc" && Array.isArray(value.content)) return value;
  return DEFAULT_DOC;
}

function parseTiptapContent(raw: any) {
  try {
    if (!raw) return DEFAULT_DOC;
    if (typeof raw === "object") return raw;
    if (typeof raw === "string") {
      const s = raw.trim();
      if (!s) return DEFAULT_DOC;
      if (s.startsWith("{") || s.startsWith("[")) return JSON.parse(s);
      return {
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: s }] }],
      };
    }
    return DEFAULT_DOC;
  } catch {
    return DEFAULT_DOC;
  }
}

// ✅ 에디터 JSON에서 본문 삽입형 미디어(imageBlock/youtubeBlock) 추출
function extractMediaFromDoc(doc: TiptapDoc) {
  const images: string[] = [];
  const youtubes: string[] = [];

  const walk = (node: any) => {
    if (!node || typeof node !== "object") return;

    const type = node.type;
    const attrs = node.attrs ?? {};

    if (type === "imageBlock" && typeof attrs.src === "string" && attrs.src.trim()) images.push(attrs.src.trim());
    if (type === "youtubeBlock" && typeof attrs.src === "string" && attrs.src.trim()) youtubes.push(attrs.src.trim());

    const children = node.content;
    if (Array.isArray(children)) children.forEach(walk);
  };

  walk(doc);

  const uniq = (arr: string[]) => Array.from(new Set(arr));
  return { images: uniq(images), youtubes: uniq(youtubes) };
}

async function getAccessToken() {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

export default function NoticeEditPage() {
  const router = useRouter();
  const params = useParams() as { id: string };
  const postId = Number(params.id);

  const [checkingAuth, setCheckingAuth] = useState(true);
  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [board, setBoard] = useState<NoticeboardRow | null>(null);
  const [post, setPost] = useState<PostRow | null>(null);

  const [title, setTitle] = useState("");
  const [doc, setDoc] = useState<TiptapDoc>(DEFAULT_DOC);
  const [pinTop, setPinTop] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let mounted = true;

    (async () => {
      // 로그인 체크
      const { data } = await supabase.auth.getSession();
      const s = data.session;

      if (!mounted) return;

      if (!s?.user?.id) {
        router.replace("/login");
        return;
      }

      setSessionUserId(s.user.id);

      // 운영자 체크(화면 접근용)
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
      } finally {
        setCheckingAuth(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [router]);

  // 보드 + 게시글 로드
  useEffect(() => {
    let mounted = true;

    const load = async () => {
      if (!Number.isFinite(postId)) {
        setErrorMsg("잘못된 게시글 번호예요.");
        setLoading(false);
        return;
      }

      setLoading(true);
      setErrorMsg(null);

      const { data: nb, error: nbErr } = await supabase
        .from("noticeboard")
        .select("id, slug, name, group_key, is_active")
        .eq("group_key", COMMUNITY_GROUP_KEY)
        .eq("slug", NOTICE_SLUG)
        .eq("is_active", true)
        .maybeSingle();

      if (!mounted) return;

      if (nbErr || !nb) {
        setBoard(null);
        setErrorMsg("공지사항 게시판을 찾지 못했어요.");
        setLoading(false);
        return;
      }

      const { data: p, error: pErr } = await supabase
        .from("posts")
        .select("id,noticeboard_id,title,content,author_id,created_at,is_pinned,pinned_at,is_removed_by_admin,is_hidden_by_reports")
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

      setTitle((p as any).title ?? "");
      setDoc(parseTiptapContent((p as any).content));
      setPinTop(!!(p as any).is_pinned);

      setLoading(false);
    };

    load();
    return () => {
      mounted = false;
    };
  }, [postId]);

  const isAuthor = !!sessionUserId && post?.author_id === sessionUserId;

  const canSubmit = useMemo(() => {
    if (checkingAuth) return false;
    if (!isAdmin) return false;
    if (!isAuthor) return false; // ✅ RLS가 owner update라서 UI도 동일하게 제한
    if (!title.trim()) return false;
    if (!board?.id) return false;
    return true;
  }, [checkingAuth, isAdmin, isAuthor, title, board?.id]);

  async function uploadOneImage(file: File): Promise<string | null> {
    setUploading(true);
    try {
      const ext = file.name.split(".").pop() || "png";
      const path = `community/${Date.now()}_${Math.random().toString(16).slice(2)}.${ext}`;

      const { error: upErr } = await supabase.storage.from("post-images").upload(path, file, {
        upsert: false,
        contentType: file.type,
        cacheControl: "3600",
      });
      if (upErr) throw upErr;

      const { data } = supabase.storage.from("post-images").getPublicUrl(path);
      return data.publicUrl ?? null;
    } catch (e: any) {
      alert(e?.message ?? "이미지 업로드 실패");
      return null;
    } finally {
      setUploading(false);
    }
  }

  async function onSubmit() {
    if (!canSubmit || !post) return;

    if (post.is_removed_by_admin) {
      alert("운영자에 의해 삭제된 공지사항은 수정할 수 없어요.");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const finalDoc = safeDoc(doc);
      const contentText = JSON.stringify(finalDoc);
      const { images, youtubes } = extractMediaFromDoc(finalDoc);

      const nowIso = new Date().toISOString();

      const { error } = await supabase
        .from("posts")
        .update({
          title: title.trim(),
          content: contentText,

          // ✅ 상단 고정
          is_pinned: !!pinTop,
          pinned_at: pinTop ? (post.pinned_at ?? nowIso) : null,

          // ✅ 레거시 미디어 컬럼도 함께 유지(있어서 쓰던 패턴 그대로)
          media_images: images,
          media_youtubes: youtubes,
        } as any)
        .eq("id", postId);

      if (error) throw error;

      router.replace(`/notices/${postId}`);
    } catch (e: any) {
      setErrorMsg(e?.message ?? "수정에 실패했어요.");
    } finally {
      setSubmitting(false);
    }
  }

  if (checkingAuth) return <div className="text-sm text-neutral-600">로그인 확인 중…</div>;

  // 운영자 아니면 차단
  if (!isAdmin) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-10">
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 text-sm text-neutral-800 shadow-sm">
          권한이 없어요.
          <div className="mt-4">
            <Link href="/notices" className="underline">
              공지사항으로
            </Link>
          </div>
        </div>
      </main>
    );
  }

  // 작성자 아니면 차단 (RLS랑 동일한 UX)
  if (!loading && post && !isAuthor) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-10">
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 text-sm text-neutral-800 shadow-sm">
          이 공지사항은 작성자만 수정할 수 있어요.
          <div className="mt-4">
            <Link href={`/notices/${postId}`} className="underline">
              공지로 돌아가기
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-4xl px-4 py-8">
        <div className="text-sm text-neutral-500">불러오는 중…</div>
      </main>
    );
  }

  if (!board || !post) {
    return (
      <main className="mx-auto w-full max-w-4xl px-4 py-8">
        <div className="text-lg font-semibold text-neutral-900">공지사항을 찾지 못했어요.</div>
        <div className="mt-4">
          <Link href="/notices" className="inline-flex rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm shadow-sm hover:bg-neutral-50">
            공지사항으로 돌아가기
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8 space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs text-neutral-500">
            <Link href="/notices" className="hover:underline">
              {board.name}
            </Link>{" "}
            / 수정
          </div>
          <h1 className="mt-2 text-2xl font-semibold">공지 수정</h1>
          <div className="mt-1 text-sm text-neutral-600">본문에서 이미지/유튜브를 원하는 위치에 바로 삽입할 수 있어요</div>
        </div>

        <div className="flex gap-2">
          <Link href={`/notices/${postId}`} className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50">
            취소
          </Link>
          <button
            type="button"
            disabled={!canSubmit || submitting}
            onClick={onSubmit}
            className="rounded-md bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-800 disabled:opacity-50"
          >
            {submitting ? "저장 중…" : "저장"}
          </button>
        </div>
      </div>

      {errorMsg ? <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{errorMsg}</div> : null}

      {/* 상단 고정 체크 */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm">
        <label className="flex items-center gap-2 text-sm text-neutral-800">
          <input type="checkbox" checked={pinTop} onChange={(e) => setPinTop(e.target.checked)} />
          게시판 상단에 고정하기(📌)
        </label>
        <div className="mt-1 text-xs text-neutral-500">체크하면 목록에서 항상 최상단에 나오게 정렬돼요.</div>
      </div>

      {/* 제목 */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm space-y-2">
        <div className="text-sm font-semibold">제목</div>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="제목을 입력해요"
          className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm"
        />
      </div>

      {/* 본문 */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm space-y-2">
        <div className="text-sm font-semibold">본문</div>
        <JobsTiptapEditor value={doc} onChange={setDoc} onUploadImage={uploadOneImage} />
        {uploading ? <div className="mt-2 text-xs text-neutral-500">이미지 업로드 중…</div> : null}
      </div>
    </main>
  );
}
