// app/community/[slug]/write/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";

import { supabase } from "@/lib/supabaseClient";
import JobsTiptapEditor from "@/components/JobsTiptapEditor";

const COMMUNITY_GROUP_KEY = "community";

type TiptapDoc = Record<string, any>;
type NoticeboardRow = { id: number; slug: string; name: string; group_key: string; is_active: boolean };
type JobsCategoryRow = { id: number; name: string; is_active: boolean; sort_order: number };

const DEFAULT_DOC: TiptapDoc = { type: "doc", content: [{ type: "paragraph" }] };

function safeDoc(value: any): TiptapDoc {
  if (value && typeof value === "object" && value.type === "doc" && Array.isArray(value.content)) return value;
  return DEFAULT_DOC;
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
      youtubes.push(attrs.src.trim()); // embed url 저장
    }

    const children = node.content;
    if (Array.isArray(children)) children.forEach(walk);
  };

  walk(doc);

  const uniq = (arr: string[]) => Array.from(new Set(arr));
  return { images: uniq(images), youtubes: uniq(youtubes) };
}

export default function CommunityWritePage() {
  const router = useRouter();
  const params = useParams() as { slug: string };

  const boardSlug = String(params?.slug ?? "");

  const [checkingAuth, setCheckingAuth] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [board, setBoard] = useState<NoticeboardRow | null>(null);

  const [title, setTitle] = useState("");
  const [doc, setDoc] = useState<TiptapDoc>(DEFAULT_DOC);

  // ✅ UI 없이 자동 적용할 카테고리 (posts.jobs_category_id NOT NULL)
  const [defaultCategoryId, setDefaultCategoryId] = useState<number | null>(null);

  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // ✅ jobs/write와 동일: 로그인 체크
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

  // ✅ 보드 로드 + 기본 카테고리 1개 자동 선택 (UI 없음)
  useEffect(() => {
    let mounted = true;

    const run = async () => {
      if (!boardSlug) return;

      setLoading(true);
      setErrorMsg(null);

      const { data: b, error: bErr } = await supabase
        .from("noticeboard")
        .select("id, slug, name, group_key, is_active")
        .eq("group_key", COMMUNITY_GROUP_KEY)
        .eq("slug", boardSlug)
        .eq("is_active", true)
        .maybeSingle();

      if (!mounted) return;

      if (bErr || !b) {
        setBoard(null);
        setErrorMsg("게시판을 불러오지 못했어요.");
        setLoading(false);
        return;
      }

      setBoard(b as NoticeboardRow);

      // ✅ 활성 카테고리 1개 자동 선택
      const { data: cats, error: cErr } = await supabase
        .from("jobs_categories")
        .select("id, name, is_active, sort_order")
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .order("id", { ascending: true })
        .limit(1);

      if (!mounted) return;

      if (cErr) {
        setDefaultCategoryId(null);
        setErrorMsg("카테고리 정보를 불러오지 못했어요.");
        setLoading(false);
        return;
      }

      const first = (cats ?? [])[0] as JobsCategoryRow | undefined;
      if (!first?.id) {
        setDefaultCategoryId(null);
        setErrorMsg("활성 카테고리가 없어서 글을 등록할 수 없어요. (jobs_categories 필요)");
        setLoading(false);
        return;
      }

      setDefaultCategoryId(Number(first.id));
      setLoading(false);
    };

    run();

    return () => {
      mounted = false;
    };
  }, [boardSlug]);

  const canSubmit = useMemo(() => {
    if (checkingAuth) return false;
    if (!userId) return false;
    if (!title.trim()) return false;
    if (!board) return false;
    if (!defaultCategoryId) return false;
    return true;
  }, [checkingAuth, userId, title, board, defaultCategoryId]);

  // ✅ JobsTiptapEditor 내부 "+ 이미지"가 호출할 업로드 함수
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
    if (!canSubmit) return;
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const finalDoc = safeDoc(doc);
      const contentText = JSON.stringify(finalDoc);

      // ✅ (옵션) 본문에서 추출해서 legacy 컬럼도 채움
      const { images, youtubes } = extractMediaFromDoc(finalDoc);

      const { data, error } = await supabase
        .from("posts")
        .insert([
          {
            noticeboard_id: Number(board!.id),
            title: title.trim(),
            content: contentText,
            author_id: userId,

            jobs_category_id: Number(defaultCategoryId),

            media_images: images,
            media_youtubes: youtubes,
          },
        ])
        .select("id")
        .maybeSingle();

      if (error) throw error;

      const newId = (data as any)?.id;
      router.replace(newId ? `/community/${boardSlug}/${newId}` : `/community/${boardSlug}`);
    } catch (e: any) {
      setErrorMsg(e?.message ?? "등록에 실패했어요.");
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

  if (!board) {
    return (
      <main className="mx-auto w-full max-w-4xl px-4 py-8">
        <div className="text-lg font-semibold text-neutral-900">게시판을 찾지 못했어요.</div>
        <div className="mt-4">
          <Link
            href="/community"
            className="inline-flex rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm shadow-sm hover:bg-neutral-50"
          >
            커뮤니티로 돌아가기
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8 space-y-6">
      {/* ✅ 상단: jobs/write 1:1 */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs text-neutral-500">
            <Link href={`/community/${boardSlug}`} className="hover:underline">
              {board.name}
            </Link>{" "}
            / 글쓰기
          </div>
          <h1 className="mt-2 text-2xl font-semibold">글쓰기</h1>
          <div className="mt-1 text-sm text-neutral-600">본문에서 이미지/유튜브를 원하는 위치에 바로 삽입할 수 있어요</div>
        </div>

        <div className="flex gap-2">
          <Link
            href={`/community/${boardSlug}`}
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
            {submitting ? "등록 중…" : "등록"}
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

      {/* 본문 */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm space-y-2">
        <div className="text-sm font-semibold">본문</div>
        <JobsTiptapEditor value={doc} onChange={setDoc} onUploadImage={uploadOneImage} />
        {uploading ? <div className="mt-2 text-xs text-neutral-500">이미지 업로드 중…</div> : null}
      </div>
    </main>
  );
}
