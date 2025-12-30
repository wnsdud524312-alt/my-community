// app/admin/events/page.tsx
"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import JobsTiptapEditor from "@/components/JobsTiptapEditor";

type AdminMe = { role: "gold" | "silver" | "bronze"; noticeboard_id: number | null } | null;
type Status = "ongoing" | "completed";
type TiptapDoc = Record<string, unknown>;

type EventRow = {
  id: number;
  title: string;
  content: string;
  status: Status;
  author_id: string;
  created_at: string;
  updated_at: string;
};

type HomeEventTileRow = {
  id: number;
  slot: number; // 1~4
  title: string;
  image_url: string;
  link_url: string | null;
  is_active: boolean;
  updated_at: string;
  created_at: string;
};

const DEFAULT_DOC: TiptapDoc = { type: "doc", content: [{ type: "paragraph" }] };

function formatDateTime(v?: string | null) {
  if (!v) return "";
  try {
    return new Date(v).toLocaleString("ko-KR");
  } catch {
    return String(v);
  }
}

export default function AdminEventsPage() {
  const [loadingMe, setLoadingMe] = useState(true);
  const [me, setMe] = useState<AdminMe>(null);

  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<EventRow[]>([]);
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  // ✅ 메인 이벤트 타일 관리 상태
  const [tilesLoading, setTilesLoading] = useState(false);
  const [tiles, setTiles] = useState<HomeEventTileRow[]>([]);
  const [tileForm, setTileForm] = useState<
    Record<
      number,
      { title: string; image_url: string; link_url: string; is_active: boolean; saving: boolean }
    >
  >({
    1: { title: "", image_url: "", link_url: "", is_active: true, saving: false },
    2: { title: "", image_url: "", link_url: "", is_active: true, saving: false },
    3: { title: "", image_url: "", link_url: "", is_active: true, saving: false },
    4: { title: "", image_url: "", link_url: "", is_active: true, saving: false },
  });

  // create form
  const [newTitle, setNewTitle] = useState("");
  const [newStatus, setNewStatus] = useState<Status>("ongoing");
  const [newDoc, setNewDoc] = useState<TiptapDoc>(DEFAULT_DOC);
  const [creating, setCreating] = useState(false);

  // edit modal
  const [editOpen, setEditOpen] = useState(false);
  const [editRow, setEditRow] = useState<EventRow | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editStatus, setEditStatus] = useState<Status>("ongoing");
  const [editDoc, setEditDoc] = useState<TiptapDoc>(DEFAULT_DOC);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let mounted = true;
    const run = async () => {
      setLoadingMe(true);
      const res = await fetch("/api/admin/me", { cache: "no-store" }).catch(() => null);
      const json = await res?.json().catch(() => ({}));
      if (!mounted) return;
      if (res?.ok) setMe((json?.admin ?? null) as AdminMe);
      else setMe(null);
      setLoadingMe(false);
    };
    run();
    return () => {
      mounted = false;
    };
  }, []);

  const isGold = me?.role === "gold";

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/events", { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error ?? "불러오기 실패");
      setRows((json?.items ?? []) as EventRow[]);
    } catch (e: any) {
      setRows([]);
      setToast({ type: "err", msg: e?.message ?? "오류가 발생했어요." });
    } finally {
      setLoading(false);
    }
  };

  // ✅ 메인 타일 불러오기
  const loadTiles = async () => {
    setTilesLoading(true);
    try {
      const res = await fetch("/api/admin/home-event-tiles", { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error ?? "메인 이벤트 타일 불러오기 실패");

      const items = (json?.items ?? []) as HomeEventTileRow[];
      setTiles(items);

      // 폼 반영 (1~4 고정)
      setTileForm((prev) => {
        const next = { ...prev };
        for (let s = 1; s <= 4; s++) {
          const r = items.find((x) => Number(x.slot) === s);
          next[s] = {
            title: r?.title ?? "",
            image_url: r?.image_url ?? "",
            link_url: r?.link_url ?? "",
            is_active: r?.is_active ?? true,
            saving: false,
          };
        }
        return next;
      });
    } catch (e: any) {
      setToast({ type: "err", msg: e?.message ?? "오류가 발생했어요." });
      setTiles([]);
    } finally {
      setTilesLoading(false);
    }
  };

  useEffect(() => {
    if (!isGold) return;
    load();
    loadTiles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isGold]);

  const canCreate = useMemo(() => {
    if (!isGold) return false;
    if (!newTitle.trim()) return false;
    const s = JSON.stringify(newDoc ?? {});
    if (!s || s === "{}") return false;
    return true;
  }, [isGold, newTitle, newDoc]);

  async function uploadOneImage(file: File): Promise<string | null> {
    try {
      const ext = file.name.split(".").pop() || "png";
      const path = `events/${Date.now()}_${Math.random().toString(16).slice(2)}.${ext}`;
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
    }
  }

  // ✅ 메인 타일 이미지 업로드
  const onTilePickImage = async (slot: number, file: File | null) => {
    if (!file) return;
    const url = await uploadOneImage(file);
    if (!url) return;

    setTileForm((prev) => ({
      ...prev,
      [slot]: { ...prev[slot], image_url: url },
    }));
  };

  // ✅ 메인 타일 저장(업서트)
  const saveTile = async (slot: number) => {
    const f = tileForm[slot];
    if (!f) return;

    if (!f.title.trim()) return alert("문구(타일 제목)를 입력해 주세요.");
    if (!f.image_url.trim()) return alert("이미지를 업로드해 주세요.");

    setTileForm((prev) => ({ ...prev, [slot]: { ...prev[slot], saving: true } }));
    try {
      const res = await fetch("/api/admin/home-event-tiles", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slot,
          title: f.title.trim(),
          image_url: f.image_url.trim(),
          link_url: f.link_url.trim() ? f.link_url.trim() : null,
          is_active: Boolean(f.is_active),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error ?? "저장 실패");

      setToast({ type: "ok", msg: `메인 이벤트 타일(${slot}) 저장됐어요.` });
      await loadTiles();
    } catch (e: any) {
      setToast({ type: "err", msg: e?.message ?? "오류가 발생했어요." });
    } finally {
      setTileForm((prev) => ({ ...prev, [slot]: { ...prev[slot], saving: false } }));
    }
  };

  const createEvent = async () => {
    if (!canCreate) return;
    setCreating(true);
    try {
      const res = await fetch("/api/admin/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle.trim(),
          status: newStatus,
          content: JSON.stringify(newDoc),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error ?? "생성 실패");

      setNewTitle("");
      setNewStatus("ongoing");
      setNewDoc(DEFAULT_DOC);
      setToast({ type: "ok", msg: "생성됐어요." });
      await load();
    } catch (e: any) {
      setToast({ type: "err", msg: e?.message ?? "오류가 발생했어요." });
    } finally {
      setCreating(false);
    }
  };

  const openEdit = (r: EventRow) => {
    setEditRow(r);
    setEditTitle(r.title ?? "");
    setEditStatus(r.status);
    try {
      const parsed = JSON.parse(r.content || "");
      setEditDoc(parsed && typeof parsed === "object" ? parsed : DEFAULT_DOC);
    } catch {
      setEditDoc(DEFAULT_DOC);
    }
    setEditOpen(true);
  };

  const saveEdit = async () => {
    if (!editRow) return;
    if (!editTitle.trim()) return alert("제목을 입력해 주세요.");
    setSaving(true);
    try {
      const res = await fetch("/api/admin/events", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editRow.id,
          title: editTitle.trim(),
          status: editStatus,
          content: JSON.stringify(editDoc),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error ?? "저장 실패");
      setToast({ type: "ok", msg: "저장됐어요." });
      setEditOpen(false);
      setEditRow(null);
      await load();
    } catch (e: any) {
      setToast({ type: "err", msg: e?.message ?? "오류가 발생했어요." });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: number) => {
    const ok = confirm("정말 삭제할까요? (이벤트에 연결된 신청글도 함께 삭제돼요)");
    if (!ok) return;
    try {
      const res = await fetch("/api/admin/events", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error ?? "삭제 실패");
      setToast({ type: "ok", msg: "삭제됐어요." });
      await load();
    } catch (e: any) {
      setToast({ type: "err", msg: e?.message ?? "오류가 발생했어요." });
    }
  };

  if (loadingMe) return <div className="p-6 text-sm">권한 확인 중…</div>;
  if (!isGold) return <div className="p-6 text-sm">권한이 없어요.</div>;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs text-neutral-500">
            <Link href="/admin" className="hover:underline">
              운영자
            </Link>{" "}
            / 이벤트 관리
          </div>
          <h1 className="mt-2 text-2xl font-semibold">이벤트 관리</h1>
          <div className="mt-1 text-sm text-neutral-600">진행중/완료, 내용 수정, 삭제를 관리해요</div>
        </div>
        <Link
          href="/events"
          className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
        >
          이벤트 페이지 보기
        </Link>
      </div>

      {toast ? (
        <div
          className={`rounded-2xl border p-4 text-sm ${
            toast.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {toast.msg}
        </div>
      ) : null}

      {/* ✅ 추가: 메인 페이지 이벤트 바로가기 관리 */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-lg font-semibold">메인 페이지 이벤트 바로가기 관리</div>
            <div className="mt-1 text-sm text-neutral-600">
              메인페이지 “이벤트 바로가기(4타일)”에 표시될 이미지/문구/링크를 관리해요
            </div>
          </div>
          <button
            type="button"
            onClick={loadTiles}
            className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
          >
            새로고침
          </button>
        </div>

        {tilesLoading ? (
          <div className="text-sm text-neutral-600">불러오는 중…</div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[1, 2, 3, 4].map((slot) => {
              const f = tileForm[slot];
              const savingTile = !!f?.saving;
              return (
                <div key={slot} className="rounded-2xl border border-neutral-200 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-semibold">슬롯 {slot}</div>
                    <label className="flex items-center gap-2 text-xs text-neutral-600">
                      <input
                        type="checkbox"
                        checked={!!f?.is_active}
                        onChange={(e) =>
                          setTileForm((prev) => ({
                            ...prev,
                            [slot]: { ...prev[slot], is_active: e.target.checked },
                          }))
                        }
                      />
                      노출
                    </label>
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
                    <div className="md:col-span-2">
                      <div className="text-xs font-semibold text-neutral-700">이미지</div>
                      <div className="mt-2 aspect-[16/10] overflow-hidden rounded-xl border border-neutral-200 bg-neutral-50">
                        {f?.image_url ? (
                          // object-cover로 깨짐 방지(원본 1280x1080 같은 큰 썸네일도 보기 좋게)
                          <img
                            src={f.image_url}
                            alt={`slot-${slot}`}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center text-xs text-neutral-500">
                            이미지 없음
                          </div>
                        )}
                      </div>

                      <div className="mt-2">
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => onTilePickImage(slot, e.target.files?.[0] ?? null)}
                          className="block w-full text-xs"
                        />
                        <div className="mt-1 text-[11px] text-neutral-500">
                          이미지 업로드 시 스토리지에 저장되고 public URL이 등록돼요
                        </div>
                      </div>
                    </div>

                    <div className="md:col-span-3 space-y-2">
                      <div className="space-y-1">
                        <div className="text-xs font-semibold text-neutral-700">문구(타일 제목)</div>
                        <input
                          value={f?.title ?? ""}
                          onChange={(e) =>
                            setTileForm((prev) => ({
                              ...prev,
                              [slot]: { ...prev[slot], title: e.target.value },
                            }))
                          }
                          placeholder="예: 12월 챌린지"
                          className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="text-xs font-semibold text-neutral-700">클릭 시 이동 링크</div>
                        <input
                          value={f?.link_url ?? ""}
                          onChange={(e) =>
                            setTileForm((prev) => ({
                              ...prev,
                              [slot]: { ...prev[slot], link_url: e.target.value },
                            }))
                          }
                          placeholder="예: /events 또는 https://..."
                          className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm"
                        />
                        <div className="text-[11px] text-neutral-500">
                          비워두면 클릭 이동이 없는 타일로 표시할 수 있어요
                        </div>
                      </div>

                      <div className="flex justify-end gap-2 pt-2">
                        <button
                          type="button"
                          disabled={savingTile}
                          onClick={() => saveTile(slot)}
                          className="rounded-md bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-800 disabled:opacity-50"
                        >
                          {savingTile ? "저장 중…" : "저장"}
                        </button>
                      </div>

                      <div className="text-[11px] text-neutral-500">
                        마지막 반영:{" "}
                        {(() => {
                          const r = tiles.find((t) => Number(t.slot) === slot);
                          return r?.updated_at ? formatDateTime(r.updated_at) : "없음";
                        })()}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 새 이벤트 만들기 */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm space-y-4">
        <div className="text-lg font-semibold">새 이벤트 만들기</div>

        <div className="space-y-2">
          <div className="text-sm font-semibold">제목</div>
          <input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="이벤트 제목"
            className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm"
          />
        </div>

        <div className="space-y-2">
          <div className="text-sm font-semibold">상태</div>
          <select
            value={newStatus}
            onChange={(e) => setNewStatus(e.target.value as Status)}
            className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm"
          >
            <option value="ongoing">진행중</option>
            <option value="completed">진행완료</option>
          </select>
        </div>

        <div className="space-y-2">
          <div className="text-sm font-semibold">내용</div>
          <JobsTiptapEditor value={newDoc} onChange={setNewDoc} onUploadImage={uploadOneImage} />
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            disabled={!canCreate || creating}
            onClick={createEvent}
            className="rounded-md bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-800 disabled:opacity-50"
          >
            {creating ? "생성 중…" : "생성"}
          </button>
        </div>
      </section>

      {/* 목록 */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="text-lg font-semibold">이벤트 목록</div>
          <button
            type="button"
            onClick={load}
            className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
          >
            새로고침
          </button>
        </div>

        {loading ? (
          <div className="mt-4 text-sm text-neutral-600">불러오는 중…</div>
        ) : rows.length === 0 ? (
          <div className="mt-4 text-sm text-neutral-600">이벤트가 없어요.</div>
        ) : (
          <div className="mt-4 divide-y">
            {rows.map((r) => (
              <div key={r.id} className="py-4 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <div className="font-semibold text-neutral-900 truncate">{r.title}</div>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] ${
                        r.status === "ongoing"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : "border-neutral-200 bg-neutral-50 text-neutral-700"
                      }`}
                    >
                      {r.status === "ongoing" ? "진행중" : "진행완료"}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-neutral-500">
                    생성 {formatDateTime(r.created_at)} · 수정 {formatDateTime(r.updated_at)}
                  </div>
                </div>

                <div className="shrink-0 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEdit(r)}
                    className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
                  >
                    수정
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(r.id)}
                    className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm text-red-600 hover:bg-neutral-50"
                  >
                    삭제
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 수정 모달 */}
      {editOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-4xl rounded-2xl bg-white p-5 shadow-lg space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="text-lg font-semibold">이벤트 수정</div>
              <button
                type="button"
                onClick={() => {
                  setEditOpen(false);
                  setEditRow(null);
                }}
                className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
              >
                닫기
              </button>
            </div>

            <div className="space-y-2">
              <div className="text-sm font-semibold">제목</div>
              <input
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm"
              />
            </div>

            <div className="space-y-2">
              <div className="text-sm font-semibold">상태</div>
              <select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value as Status)}
                className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm"
              >
                <option value="ongoing">진행중</option>
                <option value="completed">진행완료</option>
              </select>
            </div>

            <div className="space-y-2">
              <div className="text-sm font-semibold">내용</div>
              <JobsTiptapEditor value={editDoc} onChange={setEditDoc} onUploadImage={uploadOneImage} />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={saveEdit}
                className="rounded-md bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-800 disabled:opacity-50"
              >
                {saving ? "저장 중…" : "저장"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
