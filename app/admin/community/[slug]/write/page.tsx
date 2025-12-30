// app/community/[slug]/write/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

import { supabase } from "@/lib/supabaseClient";
import JobsTiptapEditor from "@/components/JobsTiptapEditor";

type TiptapDoc = Record<string, unknown>;

type JobsCategory = {
  id: number;
  name: string;
  is_active?: boolean;
};

type NoticeboardRow = {
  id: number;
  slug: string;
  name: string;
  group_key: string;
  is_active: boolean;
};

const DEFAULT_DOC: TiptapDoc = { type: "doc", content: [{ type: "paragraph" }] };
const COMMUNITY_GROUP_KEY = "community";

export default function CommunityWritePage({ params }: { params: { slug: string } }) {
  const router = useRouter();
  const boardSlug = params.slug;

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [board, setBoard] = useState<NoticeboardRow | null>(null);

  // ✅ 커뮤니티도 카테고리 필수 유지 (자동 선택)
  const [categories, setCategories] = useState<JobsCategory[]>([]);
  const [categoryId, setCategoryId] = useState<number | null>(null);

  const [title, setTitle] = useState("");
  const [doc, setDoc] = useState<TiptapDoc>(DEFAULT_DOC);

  const [checkingAuth, setCheckingAuth] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);

  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const canSubmit = useMemo(() => {
    if (checkingAuth) return false;
    if (!userId) return false;
    if (!board?.id) return false;
    if (title.trim().length < 2) return false;
    if (!categoryId) return false; // ✅ 커뮤니티도 필수(자동 선택)
    return true;
  }, [checkingAuth, userId, board?.id, title, categoryId]);

  useEffect(() => {
    let mounted = true;

    (async () => {
      setLoading(true);
      setErrorMsg(null);

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!mounted) return;

      if (!user?.id) {
        router.replace("/login");
        return;
      }

      setUserId(user.id);
      setCheckingAuth(false);

      // 1) 게시판 로드
      const { data: nb, error: nbErr } = await supabase
        .from("noticeboard")
        .select("id,slug,name,group_key,is_active")
        .eq("slug", boardSlug)
        .eq("group_key", COMMUNITY_GROUP_KEY)
        .eq("is_active", true)
        .maybeSingle();

      if (!mounted) return;

      if (nbErr || !nb) {
        setErrorMsg("게시판을 찾지 못했어요.");
        setBoard(null);
        setLoading(false);
        return;
      }

      setBoard(nb as any);

      // 2) 카테고리 로드 (활성만)
      const { data: cats, error: cErr } = await supabase
        .from("jobs_categories")
        .select("id,name,is_active")
        .eq("is_active", true)
        .order("id", { ascending: true });

      if (!mounted) return;

      if (cErr) {
        setErrorMsg("카테고리를 불러오지 못했어요.");
        setLoading(false);
        return;
      }

      const list = (cats ?? []) as JobsCategory[];
      setCategories(list);

      // ✅ 자동 선택: 첫번째 활성 카테고리
      const firstId = list[0]?.id ?? null;
      setCategoryId(firstId ? Number(firstId) : null);

      setLoading(false);
    })();

    return () => {
      mounted = false;
    };
  }, [boardSlug, router]);

  async function uploadOneImage(file: File): Promise<string | null> {
    setUploading(true);
    try {
      const ext = file.name.split(".").pop() || "png";
      const path = `community/${boardSlug}/${Date.now()}_${Math.random().toString(16).slice(2)}.${ext}`;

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

  async function submit() {
    if (!canSubmit) return;
    if (!board?.id || !userId) return;

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const contentText = JSON.stringify(doc);

      const { data, error } = await supabase
        .from("posts")
        .insert([
          {
            noticeboard_id: Number(board.id),
            title: title.trim(),
            content: contentText,
            author_id: userId,

            // ✅ 커뮤니티도 필수 유지 + 자동 선택된 값
            jobs_category_id: Number(categoryId),

            // ✅ 새 방식: 본문 삽입형, 레거시는 비움
            media_images: [],
            media_youtubes: [],
          },
        ])
        .select("id")
        .maybeSingle();

      if (error) throw error;

      const newId = (data as any)?.id;
      router.replace(newId ? `/community/${boardSlug}/${newId}` : `/community/${boardSlug}`);
    } catch (e: any) {
      setErrorMsg(e?.message ?? "저장에 실패했어요.");
    } finally {
      setSubmitting(false);
    }
  }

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
        <div className="text-sm text-red-600">{errorMsg ?? "게시판을 찾지 못했어요."}</div>
        <Link href="/community" className="mt-3 inline-block text-sm underline">
          커뮤니티로
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8 space-y-6">
      {/* 상단 (구인구직과 1:1 통일) */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs text-neutral-500">
            <Link href={`/community/${boardSlug}`} className="hover:underline">
              {board.name}
            </Link>{" "}
            / 글쓰기
          </div>
          <h1 className="mt-2 text-2xl font-semibold">글쓰기</h1>
          <div className="mt-1 text-sm text-neutral-600">
            본문에서 이미지/유튜브를 원하는 위치에 바로 삽입할 수 있어요
          </div>

          {/* ✅ 카테고리 자동 선택 상태(노출만, 선택 UI는 없음) */}
          <div className="mt-2 text-xs text-neutral-500">
            카테고리 자동 적용:{" "}
            <span className="font-medium text-neutral-700">
              {categoryId ? categories.find((c) => c.id === categoryId)?.name ?? "선택됨" : "없음"}
            </span>
          </div>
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
            onClick={submit}
            className="rounded-md bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-800 disabled:opacity-50"
          >
            {submitting ? "등록 중…" : "등록"}
          </button>
        </div>
      </div>

      {errorMsg ? <div className="text-sm text-red-600">{errorMsg}</div> : null}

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
