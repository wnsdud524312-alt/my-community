// app/boards/jobs/[id]/edit/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";

import { supabase } from "@/lib/supabaseClient";
import JobsTiptapEditor from "@/components/JobsTiptapEditor";

type TiptapDoc = Record<string, any>;

type JobsCategory = {
  id: number;
  name: string;
  is_active?: boolean;
  sort_order?: number;
};

type PostRow = {
  id: number;
  noticeboard_id: number;
  title: string | null;
  content: any;
  author_id: string | null;
  jobs_category_id: number | null;
  media_images: string[] | null;
  media_youtubes: string[] | null;
};

const DEFAULT_DOC: TiptapDoc = { type: "doc", content: [{ type: "paragraph" }] };

// ✅ 덤프 기준: jobs/write에서 jobs 게시판 noticeboard_id = 1 고정 사용 중
const NOTICEBOARD_ID_JOBS = 1;

function safeDoc(value: any): TiptapDoc {
  if (value && typeof value === "object" && value.type === "doc" && Array.isArray(value.content)) return value;
  return DEFAULT_DOC;
}

function parseTiptapContent(raw: any): TiptapDoc {
  try {
    if (!raw) return DEFAULT_DOC;
    if (typeof raw === "object") return safeDoc(raw);
    if (typeof raw === "string") {
      const s = raw.trim();
      if (!s) return DEFAULT_DOC;

      // JSON 문자열이면 파싱
      if (s.startsWith("{") || s.startsWith("[")) return safeDoc(JSON.parse(s));

      // 그냥 텍스트면 paragraph로 감싸기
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

    if (type === "imageBlock" && typeof attrs.src === "string" && attrs.src.trim()) {
      images.push(attrs.src.trim());
    }
    if (type === "youtubeBlock" && typeof attrs.src === "string" && attrs.src.trim()) {
      youtubes.push(attrs.src.trim());
    }

    const children = node.content;
    if (Array.isArray(children)) children.forEach(walk);
  };

  walk(doc);

  const uniq = (arr: string[]) => Array.from(new Set(arr));
  return { images: uniq(images), youtubes: uniq(youtubes) };
}

export default function JobsEditPage() {
  const router = useRouter();
  const params = useParams() as { id?: string };

  const postId = Number(params?.id ?? NaN);

  const [checkingAuth, setCheckingAuth] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [post, setPost] = useState<PostRow | null>(null);

  const [categories, setCategories] = useState<JobsCategory[]>([]);
  const [categoryId, setCategoryId] = useState<number | null>(null);

  const [title, setTitle] = useState("");
  const [doc, setDoc] = useState<TiptapDoc>(DEFAULT_DOC);

  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // ✅ 로그인 체크
  useEffect(() => {
    let mounted = true;
    (async () => {
      const { data } = await supabase.auth.getSession();
      const s = data.session;

      if (!mounted) return;

      if (!s?.user?.id) {
        router.replace("/login");
        return;
      }

      setUserId(s.user.id);
      setCheckingAuth(false);
    })();

    return () => {
      mounted = false;
    };
  }, [router]);

  // ✅ 카테고리 로드 (구인구직은 카테고리 선택 UI가 있어야 함)
  useEffect(() => {
    let mounted = true;
    (async () => {
      const { data, error } = await supabase
        .from("jobs_categories")
        .select("id, name, is_active, sort_order")
        .order("sort_order", { ascending: true })
        .order("id", { ascending: true });

      if (!mounted) return;

      if (error) {
        setCategories([]);
        return;
      }

      const list = (data ?? []) as JobsCategory[];
      const active = list.filter((c) => c.is_active !== false);
      setCategories(active);
    })();

    return () => {
      mounted = false;
    };
  }, []);

  // ✅ 글 로드
  useEffect(() => {
    let mounted = true;

    const run = async () => {
      if (!Number.isFinite(postId)) {
        setErrorMsg("잘못된 글 번호예요.");
        setLoading(false);
        return;
      }
      if (!userId) return;

      setLoading(true);
      setErrorMsg(null);

      const { data, error } = await supabase
        .from("posts")
        .select("id, noticeboard_id, title, content, author_id, jobs_category_id, media_images, media_youtubes")
        .eq("id", postId)
        .eq("noticeboard_id", NOTICEBOARD_ID_JOBS)
        .maybeSingle();

      if (!mounted) return;

      if (error || !data) {
        setErrorMsg("글을 불러오지 못했어요.");
        setPost(null);
        setLoading(false);
        return;
      }

      const p = data as unknown as PostRow;

      // ✅ 본인 글만 수정 가능
      if (!p.author_id || p.author_id !== userId) {
        setErrorMsg("본인 글만 수정할 수 있어요.");
        setPost(null);
        setLoading(false);
        return;
      }

      setPost(p);

      setTitle(p.title ?? "");
      setDoc(parseTiptapContent(p.content));
      setCategoryId(p.jobs_category_id ? Number(p.jobs_category_id) : null);

      setLoading(false);
    };

    run();

    return () => {
      mounted = false;
    };
  }, [postId, userId]);

  const canSubmit = useMemo(() => {
    if (checkingAuth) return false;
    if (!userId) return false;
    if (!post) return false;
    if (!title.trim()) return false;
    if (!categoryId) return false; // ✅ 구인구직은 필수
    return true;
  }, [checkingAuth, userId, post, title, categoryId]);

  // ✅ JobsTiptapEditor 이미지 업로드
  async function uploadOneImage(file: File): Promise<string | null> {
    setUploading(true);
    try {
      const ext = file.name.split(".").pop() || "png";
      const path = `jobs/${Date.now()}_${Math.random().toString(16).slice(2)}.${ext}`;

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
    if (!canSubmit) return;

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const finalDoc = safeDoc(doc);
      const contentText = JSON.stringify(finalDoc);

      const { images, youtubes } = extractMediaFromDoc(finalDoc);

      const { error } = await supabase
        .from("posts")
        .update({
          title: title.trim(),
          content: contentText,
          jobs_category_id: Number(categoryId),
          media_images: images,
          media_youtubes: youtubes,
        })
        .eq("id", Number(post!.id))
        .eq("noticeboard_id", NOTICEBOARD_ID_JOBS);

      if (error) throw error;

      router.replace(`/boards/jobs/${post!.id}`);
    } catch (e: any) {
      setErrorMsg(e?.message ?? "저장에 실패했어요.");
    } finally {
      setSubmitting(false);
    }
  }

  if (checkingAuth) return <div className="text-sm text-neutral-600">로그인 확인 중…</div>;

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-4xl px-4 py-8">
        <div className="text-sm text-neutral-500">불러오는 중…</div>
      </main>
    );
  }

  if (!post) {
    return (
      <main className="mx-auto w-full max-w-4xl px-4 py-8">
        <div className="text-sm text-red-600">{errorMsg ?? "글을 찾지 못했어요."}</div>
        <div className="mt-4">
          <Link
            href="/boards/jobs"
            className="inline-flex rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm shadow-sm hover:bg-neutral-50"
          >
            구인구직으로
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8 space-y-6">
      {/* ✅ 상단: 커뮤니티 글쓰기랑 1:1 */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs text-neutral-500">
            <Link href="/boards/jobs" className="hover:underline">
              구인구직
            </Link>{" "}
            / 글 수정
          </div>
          <h1 className="mt-2 text-2xl font-semibold">글 수정</h1>
          <div className="mt-1 text-sm text-neutral-600">본문에서 이미지/유튜브를 원하는 위치에 바로 삽입할 수 있어요</div>
        </div>

        <div className="flex gap-2">
          <Link
            href={`/boards/jobs/${post.id}`}
            className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
          >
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

      {errorMsg ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{errorMsg}</div>
      ) : null}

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

      {/* ✅ 카테고리(구인구직만 표시) */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm space-y-2">
        <div className="text-sm font-semibold">카테고리</div>
        <select
          value={categoryId ?? ""}
          onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : null)}
          className="w-full rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm"
        >
          <option value="">카테고리를 선택해요</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <div className="text-xs text-neutral-500">구인구직 게시판은 카테고리가 필수예요</div>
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
