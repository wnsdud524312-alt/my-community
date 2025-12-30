// app/inquiries/page.tsx
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

type InquiryRow = {
  id: number;
  user_id: string;
  title: string;
  status: "pending" | "answered" | "closed";
  created_at: string;
  updated_at: string;
  answered_at: string | null;
  answered_by: string | null;
};

type MsgRow = {
  id: number;
  inquiry_id: number;
  actor_user_id: string;
  actor_role: "user" | "admin";
  body: string;
  image_urls: string[] | null;
  created_at: string;
};

// ✅ 여기서 FAQ 내용을 코드로 직접 관리할 수 있어요.
// - 항목 추가: 배열에 { q, a } 한 줄 추가
// - 답변에 줄바꿈: \n 사용
const FAQ_ITEMS: Array<{ q: string; a: string }> = [
  {
    q: "모은 포인트는 어디서 사용할 수 있나요?",
    a: "상단 보유 포인트를 클릭하면 내역페이지가 나오는데 오른쪽 포인트 상점 바로가기를 통해 홍보 상품을 신청할 수 있어요.",
  },
  {
    q: "이미지를 여러 장 첨부할 수 있나요?",
    a: "가능해요. 최대 3장까지 첨부하도록 해뒀어요(원하면 제한 수 바꿀 수 있어요).",
  },
  {
    q: "문의 내용을 수정할 수 있나요?",
    a: "현재는 수정 기능은 없고, 추가 문의로 이어서 남기는 방식이에요(원하면 수정도 추가 가능).",
  },
];

// ✅ 문의 이미지 업로드 버킷명
// 이 버킷은 Supabase Storage에 직접 생성해야 해요.
const INQUIRY_BUCKET = "inquiries";

function formatDateTime(v?: string | null) {
  if (!v) return "";
  try {
    return new Date(v).toLocaleString("ko-KR");
  } catch {
    return String(v);
  }
}

async function uploadInquiryImage(file: File) {
  const safeName = (file.name || "image").replace(/[^0-9A-Za-z._-]/g, "_");
  const path = `inquiries/${Date.now()}_${Math.random().toString(16).slice(2)}_${safeName}`;

  const { error: upErr } = await supabase.storage.from(INQUIRY_BUCKET).upload(path, file, {
    upsert: true,
    cacheControl: "3600",
    contentType: file.type || "application/octet-stream",
  });
  if (upErr) throw new Error(upErr.message);

  const { data } = supabase.storage.from(INQUIRY_BUCKET).getPublicUrl(path);
  const url = data?.publicUrl ?? "";
  if (!url) throw new Error("publicUrl을 만들 수 없어요.");
  return url;
}

export default function InquiriesPage() {
  // FAQ
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  // 문의 작성
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  // 이미지
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);

  // 내 문의
  const [loadingMine, setLoadingMine] = useState(true);
  const [mine, setMine] = useState<InquiryRow[]>([]);
  const [msgs, setMsgs] = useState<MsgRow[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected = useMemo(() => (selectedId ? mine.find((x) => x.id === selectedId) ?? null : null), [
    selectedId,
    mine,
  ]);

  const selectedMsgs = useMemo(() => {
    if (!selectedId) return [];
    return msgs.filter((m) => m.inquiry_id === selectedId);
  }, [msgs, selectedId]);

  const loadMine = async () => {
    setLoadingMine(true);
    setToast(null);

    try {
      const res = await fetch("/api/inquiries/mine", { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error ?? "내 문의를 불러오지 못했어요.");

      const list = (json?.inquiries ?? []) as InquiryRow[];
      const m = (json?.messages ?? []) as MsgRow[];
      setMine(list);
      setMsgs(m);
      setSelectedId((prev) => {
        if (prev && list.some((x) => x.id === prev)) return prev;
        return list[0]?.id ?? null;
      });
    } catch (e: any) {
      setMine([]);
      setMsgs([]);
      setSelectedId(null);
      setToast({ type: "err", msg: e?.message ?? "내 문의를 불러오지 못했어요." });
    } finally {
      setLoadingMine(false);
    }
  };

  useEffect(() => {
    loadMine();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onPickImages = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    if (uploading) return;

    // ✅ 최대 3장 제한(원하면 숫자만 바꾸면 돼요)
    const remain = Math.max(0, 3 - imageUrls.length);
    const take = Array.from(files).slice(0, remain);
    if (take.length === 0) return;

    setUploading(true);
    try {
      const uploaded: string[] = [];
      for (const f of take) {
        const url = await uploadInquiryImage(f);
        uploaded.push(url);
      }
      setImageUrls((prev) => [...prev, ...uploaded]);
    } catch (e: any) {
      setToast({ type: "err", msg: e?.message ?? "이미지 업로드 실패" });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const submit = async () => {
    if (submitting) return;
    setToast(null);

    const t = title.trim();
    const b = body.trim();
    if (!t) return setToast({ type: "err", msg: "제목을 입력해 주세요." });
    if (!b) return setToast({ type: "err", msg: "내용을 입력해 주세요." });

    setSubmitting(true);
    try {
      const res = await fetch("/api/inquiries/create", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: t, body: b, image_urls: imageUrls }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error ?? "문의 전송 실패");

      setTitle("");
      setBody("");
      setImageUrls([]);
      setToast({ type: "ok", msg: "문의가 접수됐어요. 답변이 달리면 여기서 확인할 수 있어요." });
      await loadMine();
    } catch (e: any) {
      setToast({ type: "err", msg: e?.message ?? "문의 전송 실패" });
    } finally {
      setSubmitting(false);
    }
  };

  const statusLabel = (s: InquiryRow["status"]) =>
    s === "pending" ? "답변 대기중" : s === "answered" ? "답변 완료" : "종료";

  const statusBadge = (s: InquiryRow["status"]) =>
    s === "pending"
      ? "bg-amber-50 border-amber-200 text-amber-800"
      : s === "answered"
      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
      : "bg-neutral-50 border-neutral-200 text-neutral-700";

  return (
    <main className="mx-auto max-w-6xl p-6">
      <div className="mb-5">
        <h1 className="text-xl font-semibold">문의</h1>
        <div className="mt-1 text-sm text-neutral-600">
          자주 묻는 질문을 확인하거나, 오른쪽에서 바로 문의를 남길 수 있어요.
        </div>
      </div>

      {toast && (
        <div
          className={`mb-4 rounded-xl border p-3 text-sm ${
            toast.type === "ok" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {toast.msg}
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-12">
        {/* LEFT: FAQ */}
        <section className="md:col-span-6 rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
          <div className="text-lg font-semibold">자주 묻는 질문</div>
          <div className="mt-3 space-y-2">
            {FAQ_ITEMS.map((it, idx) => {
              const open = openFaqIdx === idx;
              return (
                <div key={idx} className="rounded-xl border border-neutral-200 overflow-hidden">
                  <div className="flex items-center justify-between gap-3 bg-neutral-50 px-4 py-3">
                    <div className="text-sm font-medium text-neutral-900">{it.q}</div>
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx((prev) => (prev === idx ? null : idx))}
                      className="shrink-0 rounded-lg border border-neutral-200 bg-white px-3 py-1 text-sm hover:bg-neutral-50"
                      aria-label={open ? "닫기" : "열기"}
                      title={open ? "닫기" : "열기"}
                    >
                      {open ? "-" : "+"}
                    </button>
                  </div>

                  {open && (
                    <div className="px-4 py-3 text-sm text-neutral-700 whitespace-pre-line">{it.a}</div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-4 text-xs text-neutral-500">
            ✅ 자주 묻는 질문은 홈페이지 업데이트 내용에 따라 내용이 변경될 수 있습니다.
          </div>
        </section>

        {/* RIGHT: 문의하기 */}
        <section className="md:col-span-6 rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
          <div className="text-lg font-semibold">문의하기</div>

          <div className="mt-4 space-y-3">
            <label className="block">
              <div className="mb-1 text-sm font-medium">제목</div>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-400"
                placeholder="문의 제목을 입력해 주세요"
              />
            </label>

            <label className="block">
              <div className="mb-1 text-sm font-medium">내용</div>
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={7}
                className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-400"
                placeholder="문의 내용을 자세히 작성해 주세요"
              />
            </label>

            <div className="rounded-xl border border-neutral-200 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-medium">이미지 첨부</div>
                <div className="text-xs text-neutral-500">최대 3장</div>
              </div>

              <div className="mt-2 flex flex-wrap gap-2">
                {imageUrls.map((u, i) => (
                  <div key={u} className="flex items-center gap-2 rounded-lg border border-neutral-200 bg-white px-2 py-1 text-xs">
                    <a href={u} target="_blank" rel="noreferrer" className="truncate max-w-[220px] text-neutral-700 hover:underline">
                      {`이미지 ${i + 1}`}
                    </a>
                    <button
                      type="button"
                      className="text-red-600 hover:underline"
                      onClick={() => setImageUrls((prev) => prev.filter((x) => x !== u))}
                      aria-label="삭제"
                      title="삭제"
                    >
                      삭제
                    </button>
                  </div>
                ))}
              </div>

              <div className="mt-3 flex items-center gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => onPickImages(e.target.files)}
                  className="text-sm"
                />
                <div className="text-xs text-neutral-500">
                  {uploading ? "업로드 중…" : "이미지 선택 후 자동 업로드돼요."}
                </div>
              </div>

              <div className="mt-2 text-xs text-neutral-500">
                최대 3개의 이미지까지 업로드 할 수 있습니다.
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={submit}
                disabled={submitting || uploading}
                className="rounded-xl bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
              >
                {submitting ? "전송 중…" : "문의 전송"}
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* 내 문의 내역 */}
      <section className="mt-6 rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-lg font-semibold">내 문의 내역</div>
            <div className="mt-1 text-sm text-neutral-600">내가 작성한 문의와 답변을 확인할 수 있어요.</div>
          </div>

          <button
            type="button"
            onClick={loadMine}
            disabled={loadingMine}
            className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50 disabled:opacity-50"
          >
            {loadingMine ? "불러오는 중…" : "새로고침"}
          </button>
        </div>

        {loadingMine ? (
          <div className="mt-4 text-sm text-neutral-600">불러오는 중…</div>
        ) : mine.length === 0 ? (
          <div className="mt-4 text-sm text-neutral-600">아직 문의 내역이 없어요.</div>
        ) : (
          <div className="mt-4 grid gap-4 md:grid-cols-12">
            <div className="md:col-span-5 rounded-2xl border border-neutral-200 overflow-hidden">
              <div className="border-b bg-neutral-50 px-4 py-3 text-sm font-semibold">문의 목록</div>
              <div className="divide-y">
                {mine.map((it) => (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => setSelectedId(it.id)}
                    className={`w-full text-left px-4 py-3 hover:bg-neutral-50 ${
                      selectedId === it.id ? "bg-neutral-50" : "bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-sm font-medium text-neutral-900 truncate">{it.title}</div>
                      <span className={`shrink-0 rounded-full border px-2 py-0.5 text-xs ${statusBadge(it.status)}`}>
                        {statusLabel(it.status)}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-neutral-500">
                      #{it.id} · {formatDateTime(it.created_at)}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="md:col-span-7 rounded-2xl border border-neutral-200 overflow-hidden">
              <div className="border-b bg-neutral-50 px-4 py-3 text-sm font-semibold">
                {selected ? `문의 #${selected.id}` : "문의 선택"}
              </div>

              {!selected ? (
                <div className="p-4 text-sm text-neutral-600">왼쪽에서 문의를 선택해 주세요.</div>
              ) : (
                <div className="p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-semibold">{selected.title}</div>
                    <span className={`rounded-full border px-2 py-0.5 text-xs ${statusBadge(selected.status)}`}>
                      {statusLabel(selected.status)}
                    </span>
                  </div>

                  <div className="text-xs text-neutral-500">
                    작성: {formatDateTime(selected.created_at)}
                    {selected.answered_at ? ` · 답변: ${formatDateTime(selected.answered_at)}` : ""}
                  </div>

                  <div className="mt-2 space-y-2">
                    {selectedMsgs.map((m) => (
                      <div
                        key={m.id}
                        className={`rounded-2xl border p-3 ${
                          m.actor_role === "admin"
                            ? "border-emerald-200 bg-emerald-50"
                            : "border-neutral-200 bg-white"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-xs font-semibold">
                            {m.actor_role === "admin" ? "운영자 답변" : "내 문의"}
                          </div>
                          <div className="text-xs text-neutral-500">{formatDateTime(m.created_at)}</div>
                        </div>

                        <div className="mt-2 text-sm text-neutral-800 whitespace-pre-line">{m.body}</div>

                        {Array.isArray(m.image_urls) && m.image_urls.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {m.image_urls.map((u, i) => (
                              <a
                                key={`${m.id}-${u}`}
                                href={u}
                                target="_blank"
                                rel="noreferrer"
                                className="rounded-lg border border-neutral-200 bg-white px-2 py-1 text-xs text-neutral-700 hover:underline"
                              >
                                {`이미지 ${i + 1}`}
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
