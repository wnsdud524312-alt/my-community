// app/event-posts/[id]/edit/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";
import JobsTiptapEditor from "@/components/JobsTiptapEditor";

type TiptapDoc = Record<string, unknown>;
type PostRow = { id: number; event_id: number; author_id: string; content: any };
type EventRow = { id: number; title: string; status: "ongoing" | "completed" };

const DEFAULT_DOC: TiptapDoc = { type: "doc", content: [{ type: "paragraph" }] };

function parseTiptapContent(raw: any) {
  if (raw && typeof raw === "object" && raw.type === "doc" && Array.isArray(raw.content)) return raw;
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.type === "doc" && Array.isArray(parsed.content)) return parsed;
    } catch {}
  }
  return DEFAULT_DOC;
}

export default function EventPostEditPage() {
  const router = useRouter();
  const params = useParams() as { id: string };
  const postId = Number(params.id);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [sessionUserId, setSessionUserId] = useState<string | null>(null);

  const [post, setPost] = useState<PostRow | null>(null);
  const [event, setEvent] = useState<EventRow | null>(null);

  const [doc, setDoc] = useState<TiptapDoc>(DEFAULT_DOC);

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      setLoading(true);
      setErrorMsg(null);

      const { data: u } = await supabase.auth.getUser();
      if (!mounted) return;
      const uid = u?.user?.id ?? null;
      setSessionUserId(uid);

      const { data: p, error: pErr } = await supabase
        .from("event_posts")
        .select("id,event_id,author_id,content")
        .eq("id", postId)
        .maybeSingle();

      if (!mounted) return;
      if (pErr || !p) {
        setErrorMsg("게시글을 불러오지 못했어요. (권한이 없을 수도 있어요)");
        setLoading(false);
        return;
      }

      // 본인만 수정 버튼 노출(골드도 수정은 가능하지만 요구사항은 본인 수정)
      if (!uid || (p as any).author_id !== uid) {
        setErrorMsg("수정 권한이 없어요.");
        setLoading(false);
        return;
      }

      setPost(p as any);
      setDoc(parseTiptapContent((p as any).content));

      const { data: e } = await supabase.from("events").select("id,title,status").eq("id", (p as any).event_id).maybeSingle();
      if (!mounted) return;
      setEvent((e ?? null) as any);

      setLoading(false);
    })();

    return () => {
      mounted = false;
    };
  }, [postId]);

  const canSave = useMemo(() => {
    if (loading) return false;
    if (!sessionUserId) return false;
    if (!post) return false;
    return true;
  }, [loading, sessionUserId, post]);

  async function uploadOneImage(file: File): Promise<string | null> {
    setUploading(true);
    try {
      const ext = file.name.split(".").pop() || "png";
      const path = `event-posts/${Date.now()}_${Math.random().toString(16).slice(2)}.${ext}`;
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

  async function onSave() {
    if (!canSave || !post) return;
    setSaving(true);
    try {
      const contentText = JSON.stringify(doc);
      const { error } = await supabase.from("event_posts").update({ content: contentText }).eq("id", postId);
      if (error) throw error;

      router.replace(`/event-posts/${postId}`);
    } catch (e: any) {
      alert(e?.message ?? "저장에 실패했어요.");
    } finally {
      setSaving(false);
    }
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
          {errorMsg ?? "수정할 수 없어요."}
        </div>
        <div className="mt-4">
          <Link href="/event-posts" className="text-sm text-neutral-700 hover:underline">
            신청글 목록으로 돌아가기
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8 space-y-6">
      {/* 상단 (write 1:1) */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs text-neutral-500">
            <Link href={`/event-posts/${postId}`} className="hover:underline">
              이벤트 신청글
            </Link>{" "}
            / 수정
          </div>
          <h1 className="mt-2 text-2xl font-semibold">글 수정</h1>
          <div className="mt-1 text-sm text-neutral-600">제목은 고정이고, 본문만 수정할 수 있어요</div>
        </div>

        <div className="flex gap-2">
          <Link
            href={`/event-posts/${postId}`}
            className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
          >
            취소
          </Link>
          <button
            type="button"
            disabled={!canSave || saving}
            onClick={onSave}
            className="rounded-md bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-800 disabled:opacity-50"
          >
            {saving ? "저장 중…" : "저장"}
          </button>
        </div>
      </div>

      {/* 제목 고정 */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm space-y-2">
        <div className="text-sm font-semibold">제목</div>
        <div className="text-sm text-neutral-700">비밀 게시글 입니다.</div>
      </div>

      {/* 이벤트 표시(변경 불가) */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm space-y-2">
        <div className="text-sm font-semibold">이벤트</div>
        <div className="text-sm text-neutral-700">{event?.title ?? `이벤트#${post.event_id}`}</div>
        <div className="text-xs text-neutral-500">이벤트는 변경하지 않아요</div>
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
