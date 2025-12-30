// app/event-posts/write/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";
import JobsTiptapEditor from "@/components/JobsTiptapEditor";

type TiptapDoc = Record<string, unknown>;
type EventRow = { id: number; title: string; status: "ongoing" | "completed" };

const DEFAULT_DOC: TiptapDoc = { type: "doc", content: [{ type: "paragraph" }] };

export default function EventPostWritePage() {
  const router = useRouter();

  const [checkingAuth, setCheckingAuth] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);

  const [events, setEvents] = useState<EventRow[]>([]);
  const [eventId, setEventId] = useState<number | null>(null);

  const [doc, setDoc] = useState<TiptapDoc>(DEFAULT_DOC);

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
        .from("events")
        .select("id,title,status")
        .eq("status", "ongoing")
        .order("created_at", { ascending: false });

      if (error) {
        console.error("events fetch error:", error);
        setEvents([]);
        return;
      }
      setEvents((data ?? []) as any);
    })();
  }, []);

  const canSubmit = useMemo(() => {
    if (checkingAuth) return false;
    if (!userId) return false;
    if (!eventId) return false;
    return true;
  }, [checkingAuth, userId, eventId]);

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

  async function onSubmit() {
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      const contentText = JSON.stringify(doc);
      const { data, error } = await supabase
        .from("event_posts")
        .insert([{ event_id: eventId, author_id: userId, content: contentText }])
        .select("id")
        .maybeSingle();

      if (error) throw error;

      const newId = (data as any)?.id;
      router.replace(newId ? `/event-posts/${newId}` : "/event-posts");
    } catch (e: any) {
      alert(e?.message ?? "등록에 실패했어요.");
    } finally {
      setSubmitting(false);
    }
  }

  if (checkingAuth) return <div className="text-sm text-neutral-600">로그인 확인 중…</div>;

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8 space-y-6">
      {/* 상단 (jobs/write 1:1) */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs text-neutral-500">
            <Link href="/event-posts" className="hover:underline">
              이벤트 신청글
            </Link>{" "}
            / 글쓰기
          </div>
          <h1 className="mt-2 text-2xl font-semibold">글쓰기</h1>
          <div className="mt-1 text-sm text-neutral-600">진행중 이벤트를 선택해서 신청글을 작성해요</div>
        </div>
        <div className="flex gap-2">
          <Link
            href="/event-posts"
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

      {/* 제목(고정 안내) */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm space-y-2">
        <div className="text-sm font-semibold">제목</div>
        <div className="text-sm text-neutral-700">비밀 게시글 입니다.</div>
        <div className="text-xs text-neutral-500">목록/상세 모두 이 제목으로만 표시돼요</div>
      </div>

      {/* 이벤트 선택(필수) */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm space-y-2">
        <div className="text-sm font-semibold">이벤트 선택 (진행중만)</div>
        <select
          value={eventId ?? ""}
          onChange={(e) => setEventId(Number(e.target.value) || null)}
          className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm"
        >
          <option value="">이벤트를 선택해요</option>
          {events.map((ev) => (
            <option key={ev.id} value={ev.id}>
              {ev.title}
            </option>
          ))}
        </select>
        {!eventId ? <div className="text-xs text-red-600">이벤트를 선택해야 등록할 수 있어요</div> : null}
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
