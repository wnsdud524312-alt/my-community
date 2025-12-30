// app/admin/inquiries/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";

type InquiryRow = {
  id: number;
  user_id: string;
  title: string;
  status: "pending" | "answered" | "closed";
  created_at: string;
  updated_at: string;
  answered_at: string | null;
  answered_by: string | null;

  // API에서 내려주는 닉네임
  user_nickname_full?: string | null;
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

function formatDateTime(v?: string | null) {
  if (!v) return "";
  try {
    return new Date(v).toLocaleString("ko-KR");
  } catch {
    return String(v);
  }
}

export default function AdminInquiriesPage() {
  const [loading, setLoading] = useState(true);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const [status, setStatus] = useState<"pending" | "answered" | "closed" | "all">("pending");
  const [rows, setRows] = useState<InquiryRow[]>([]);
  const [msgs, setMsgs] = useState<MsgRow[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const [answer, setAnswer] = useState("");
  const [saving, setSaving] = useState(false);

  const selected = useMemo(
    () => (selectedId ? rows.find((x) => x.id === selectedId) ?? null : null),
    [rows, selectedId]
  );

  const selectedMsgs = useMemo(
    () => (selectedId ? msgs.filter((m) => m.inquiry_id === selectedId) : []),
    [msgs, selectedId]
  );

  const load = async () => {
    setLoading(true);
    setErrMsg(null);

    try {
      const res = await fetch(`/api/admin/inquiries?status=${status}`, {
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error ?? "문의 목록을 불러오지 못했어요.");

      const list = (json?.inquiries ?? []) as InquiryRow[];
      const m = (json?.messages ?? []) as MsgRow[];

      setRows(list);
      setMsgs(m);

      setSelectedId((prev) => {
        if (prev && list.some((x) => x.id === prev)) return prev;
        return list[0]?.id ?? null;
      });

      setAnswer("");
    } catch (e: any) {
      setRows([]);
      setMsgs([]);
      setSelectedId(null);
      setErrMsg(e?.message ?? "문의 목록을 불러오지 못했어요.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const statusLabel = (s: InquiryRow["status"]) =>
    s === "pending" ? "답변 대기중" : s === "answered" ? "답변 완료" : "종료";

  const statusBadge = (s: InquiryRow["status"]) =>
    s === "pending"
      ? "bg-amber-50 border-amber-200 text-amber-800"
      : s === "answered"
      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
      : "bg-neutral-50 border-neutral-200 text-neutral-700";

  // ✅ 여기 중요: id를 문자열로 강제해서 URL 생성
  const submitAnswer = async () => {
    if (!selectedId || !Number.isFinite(selectedId) || selectedId <= 0) {
      alert("잘못된 문의 id예요.");
      return;
    }
    if (saving) return;

    const msg = answer.trim();
    if (!msg) {
      alert("답변 내용을 입력해 주세요.");
      return;
    }

    setSaving(true);
    try {
      const idStr = String(selectedId);

      const res = await fetch(
        `/api/admin/inquiries/${encodeURIComponent(idStr)}/answer`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ body: msg }),
        }
      );

      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error ?? "답변 실패");

      setAnswer("");
      await load();
    } catch (e: any) {
      alert(e?.message ?? "답변 실패");
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="mx-auto max-w-6xl p-6">
      <div className="mb-4 flex items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">문의 관리</h1>
          <div className="mt-1 text-sm text-neutral-600">실버 이상만 접근 가능해요.</div>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as any)}
            className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm"
            disabled={loading}
          >
            <option value="pending">답변 대기중</option>
            <option value="answered">답변 완료</option>
            <option value="closed">종료</option>
            <option value="all">전체</option>
          </select>

          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50 disabled:opacity-50"
          >
            {loading ? "불러오는 중…" : "새로고침"}
          </button>
        </div>
      </div>

      {errMsg && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {errMsg}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-12">
        {/* LEFT: 문의 목록 */}
        <section className="md:col-span-5 rounded-2xl border border-neutral-200 bg-white shadow-sm overflow-hidden">
          <div className="border-b bg-neutral-50 px-4 py-3 text-sm font-semibold">문의 목록</div>

          {loading ? (
            <div className="p-4 text-sm text-neutral-600">불러오는 중…</div>
          ) : rows.length === 0 ? (
            <div className="p-4 text-sm text-neutral-600">문의가 없어요.</div>
          ) : (
            <div className="divide-y">
              {rows.map((it) => {
                const nick = (it.user_nickname_full ?? "").trim();
                return (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => setSelectedId(it.id)}
                    className={`w-full text-left px-4 py-3 hover:bg-neutral-50 ${
                      selectedId === it.id ? "bg-neutral-50" : "bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-sm font-medium truncate">{it.title}</div>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-xs ${statusBadge(
                          it.status
                        )}`}
                      >
                        {statusLabel(it.status)}
                      </span>
                    </div>

                    <div className="mt-1 text-xs text-neutral-500">
                      #{it.id} · {nick ? `닉네임: ${nick}` : `user: ${it.user_id}`} ·{" "}
                      {formatDateTime(it.created_at)}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* RIGHT: 문의 상세 */}
        <section className="md:col-span-7 rounded-2xl border border-neutral-200 bg-white shadow-sm overflow-hidden">
          <div className="border-b bg-neutral-50 px-4 py-3 text-sm font-semibold">
            {selected ? `문의 #${selected.id}` : "문의 선택"}
          </div>

          {!selected ? (
            <div className="p-4 text-sm text-neutral-600">왼쪽에서 문의를 선택해 주세요.</div>
          ) : (
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-semibold">{selected.title}</div>
                <span
                  className={`rounded-full border px-2 py-0.5 text-xs ${statusBadge(
                    selected.status
                  )}`}
                >
                  {statusLabel(selected.status)}
                </span>
              </div>

              <div className="text-xs text-neutral-500">
                작성: {formatDateTime(selected.created_at)}
                {selected.answered_at ? ` · 답변: ${formatDateTime(selected.answered_at)}` : ""}
                {selected.answered_by ? ` · 답변자: ${selected.answered_by}` : ""}
              </div>

              <div className="space-y-2">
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
                        {m.actor_role === "admin" ? "운영자" : "사용자"}
                      </div>
                      <div className="text-xs text-neutral-500">
                        {formatDateTime(m.created_at)}
                      </div>
                    </div>

                    <div className="mt-2 text-sm whitespace-pre-line">{m.body}</div>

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

              {/* 답변 작성: pending일 때만 */}
              {selected.status === "pending" && (
                <div className="mt-3 rounded-2xl border border-neutral-200 p-3">
                  <div className="text-sm font-semibold">답변 작성</div>
                  <textarea
                    value={answer}
                    onChange={(e) => setAnswer(e.target.value)}
                    rows={5}
                    className="mt-2 w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-400"
                    placeholder="답변 내용을 입력해 주세요"
                  />
                  <div className="mt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={submitAnswer}
                      disabled={saving}
                      className="rounded-xl bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
                    >
                      {saving ? "저장 중…" : "답변 등록"}
                    </button>
                  </div>

                  <div className="mt-2 text-xs text-neutral-500">
                    답변 등록 시 상태가 “답변 완료”로 바뀌고 answered_by / answered_at 이
                    기록돼요.
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
