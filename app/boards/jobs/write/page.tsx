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

const DEFAULT_DOC: TiptapDoc = { type: "doc", content: [{ type: "paragraph" }] };

export default function JobsWritePage() {
  const router = useRouter();

  const [checkingAuth, setCheckingAuth] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [contentJson, setContentJson] = useState<TiptapDoc>(DEFAULT_DOC);

  const [categories, setCategories] = useState<JobsCategory[]>([]);
  const [categoryId, setCategoryId] = useState<number | null>(null);

  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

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

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase
        .from("jobs_categories")
        .select("id, name, is_active")
        .order("id", { ascending: true });

      if (error) {
        console.error("jobs_categories fetch error:", error);
        setCategories([]);
        return;
      }

      const list = (data ?? []) as JobsCategory[];
      const active = list.filter((c) => c.is_active !== false);
      setCategories(active);
    })();
  }, []);

  const canSubmit = useMemo(() => {
    if (checkingAuth) return false;
    if (!userId) return false;
    if (!title.trim()) return false;
    if (!categoryId) return false; // ✅ 구인구직 필수
    return true;
  }, [checkingAuth, userId, title, categoryId]);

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

    try {
      const noticeboardId = 1; // jobs 고정

      const contentText = JSON.stringify(contentJson);

      const { data, error } = await supabase
        .from("posts")
        .insert([
          {
            noticeboard_id: noticeboardId,
            title: title.trim(),
            content: contentText,
            author_id: userId,

            jobs_category_id: categoryId,

            // ✅ 새 방식은 본문에 삽입, 레거시는 비움
            media_images: [],
            media_youtubes: [],
          },
        ])
        .select("id")
        .maybeSingle();

      if (error) throw error;

      const newId = (data as any)?.id;
      router.replace(newId ? `/boards/jobs/${newId}` : "/boards/jobs");
    } catch (e: any) {
      alert(e?.message ?? "등록에 실패했어요.");
    } finally {
      setSubmitting(false);
    }
  }

  if (checkingAuth) return <div className="text-sm text-neutral-600">로그인 확인 중…</div>;

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8 space-y-6">
      {/* 상단 */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs text-neutral-500">
            <Link href="/boards/jobs" className="hover:underline">
              구인구직
            </Link>{" "}
            / 글쓰기
          </div>
          <h1 className="mt-2 text-2xl font-semibold">글쓰기</h1>
          <div className="mt-1 text-sm text-neutral-600">본문에서 이미지/유튜브를 원하는 위치에 바로 삽입할 수 있어요</div>
        </div>

        <div className="flex gap-2">
          <Link
            href="/boards/jobs"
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

      {/* 카테고리(필수) */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm space-y-2">
        <div className="text-sm font-semibold">카테고리 (필수)</div>
        <select
          value={categoryId ?? ""}
          onChange={(e) => setCategoryId(Number(e.target.value) || null)}
          className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm"
        >
          <option value="">카테고리를 선택해요</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        {!categoryId ? <div className="text-xs text-red-600">카테고리를 선택해야 등록할 수 있어요</div> : null}
      </div>

      {/* 본문 */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm space-y-2">
        <div className="text-sm font-semibold">본문</div>
        <JobsTiptapEditor value={contentJson} onChange={setContentJson} onUploadImage={uploadOneImage} />
        {uploading ? <div className="mt-2 text-xs text-neutral-500">이미지 업로드 중…</div> : null}
      </div>
    </main>
  );
}
