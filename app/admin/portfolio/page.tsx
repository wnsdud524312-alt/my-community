// app/admin/portfolio/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

type AdminRole = { role: "gold" | "silver" | "bronze"; noticeboard_id: number | null };

type SiteAdRow = {
  id: number;
  kind: "banner" | "copy" | "youtube" | "event";
  title: string | null;
  body: string | null;
  image_url: string | null;
  video_url: string | null;
  link_url: string | null;
  is_active: boolean;
  sort_order: number;
  placement_slug: string | null;
  placement_slot: number | null;
  created_at: string;
  updated_at: string;
};

const PLACEMENT_SLUG = "portfolio";

// ✅ 덤프 기준: 기존 광고 관리에서 사용 중인 버킷명
const ADS_BUCKET = "ads";

// slot 정의
const SLOTS = [
  { slot: 0, label: "1번 이미지(상단)", kind: "banner" as const },
  { slot: 1, label: "유튜브 1", kind: "youtube" as const },
  { slot: 2, label: "유튜브 2", kind: "youtube" as const },
  { slot: 3, label: "유튜브 3", kind: "youtube" as const },
  { slot: 4, label: "유튜브 4", kind: "youtube" as const },
  { slot: 5, label: "유튜브 5", kind: "youtube" as const },
  { slot: 6, label: "유튜브 6", kind: "youtube" as const },
  { slot: 7, label: "2번 이미지(하단)", kind: "banner" as const },
];

type FormState = {
  id?: number;
  kind: "banner" | "youtube";
  is_active: boolean;
  sort_order: number;

  // ✅ banner: DB에는 “스토리지 경로(path)” 저장 (예: portfolio/banners/slot-0/xxx.png)
  image_path: string;

  // youtube
  video_url: string;

  // 선택
  link_url: string;
};

function resolvePublicUrlFromPath(pathOrUrl: string) {
  const v = (pathOrUrl ?? "").trim();
  if (!v) return "";
  if (/^https?:\/\//i.test(v)) return v;
  const { data } = supabase.storage.from(ADS_BUCKET).getPublicUrl(v);
  return data?.publicUrl ?? "";
}

async function uploadBannerToStorage(slot: number, file: File) {
  // ✅ 여기에서 저장 경로 규칙을 “코드로” 바꾸면 됨
  // 예: 파일명 규칙, 폴더 구조, 슬롯별 고정 파일명 등
  // ----------------------------
  const safeName = file.name.replace(/[^\w.\-]+/g, "_");
  const objectPath = `portfolio/banners/slot-${slot}/${Date.now()}_${safeName}`;
  // ----------------------------

  const { error } = await supabase.storage.from(ADS_BUCKET).upload(objectPath, file, {
    upsert: true,
    contentType: file.type || "application/octet-stream",
  });
  if (error) throw new Error(`스토리지 업로드 실패: ${error.message}`);

  return objectPath; // ✅ DB에는 “이 경로”를 저장
}

export default function AdminPortfolioPage() {
  const [loadingAdmin, setLoadingAdmin] = useState(true);
  const [admin, setAdmin] = useState<AdminRole | null>(null);

  const [loading, setLoading] = useState(true);
  const [ads, setAds] = useState<SiteAdRow[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  // 폼 상태(슬롯별)
  const [forms, setForms] = useState<Record<number, FormState>>({});

  // 업로드 중 표시(슬롯별)
  const [uploadingSlot, setUploadingSlot] = useState<number | null>(null);

  // 1) 권한 확인
  useEffect(() => {
    const run = async () => {
      try {
        const res = await fetch("/api/admin/me", { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        setAdmin(json.admin ?? null);
      } finally {
        setLoadingAdmin(false);
      }
    };
    run();
  }, []);

  // 2) site_ads 로딩 (골드만) — 덤프에 /api/admin/ads 존재 :contentReference[oaicite:1]{index=1}
  const load = async () => {
    setLoading(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/ads", { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error ?? "불러오기 실패");

      const all: SiteAdRow[] = json?.ads ?? [];
      const mine = all.filter((r) => r.placement_slug === PLACEMENT_SLUG);

      setAds(mine);

      // 슬롯별 기본 폼 구성
      const next: Record<number, FormState> = {};
      for (const s of SLOTS) {
        const found = mine.find((r) => r.placement_slot === s.slot && r.kind === s.kind);

        next[s.slot] = {
          id: found?.id,
          kind: s.kind,
          is_active: found?.is_active ?? true,
          sort_order: found?.sort_order ?? s.slot,
          image_path: found?.image_url ?? "", // ✅ DB(image_url)에 들어있는 값이 “스토리지 경로”
          video_url: found?.video_url ?? "",
          link_url: found?.link_url ?? "",
        };
      }
      setForms(next);
    } catch (e: any) {
      setMsg(e?.message ?? "불러오기 실패");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!loadingAdmin && admin?.role === "gold") load();
  }, [loadingAdmin, admin?.role]);

  if (loadingAdmin) return <div className="p-6 text-sm">권한 확인 중…</div>;
  if (!admin) return <div className="p-6 text-sm">권한이 없어요.</div>;
  if (admin.role !== "gold") return <div className="p-6 text-sm">골드 권한만 접근할 수 있어요.</div>;

  const setField = (slot: number, key: keyof FormState, value: any) => {
    setForms((prev) => ({
      ...prev,
      [slot]: { ...prev[slot], [key]: value },
    }));
  };

  const upsertSlot = async (slot: number) => {
    setMsg(null);

    const f = forms[slot];
    if (!f) return;

    // ✅ 입력 검증(최소)
    if (f.kind === "banner") {
      if (f.image_path.trim().length === 0) {
        setMsg(`[슬롯 ${slot}] 배너 이미지를 업로드해 주세요.`);
        return;
      }
    } else {
      if (f.video_url.trim().length === 0) {
        setMsg(`[슬롯 ${slot}] 유튜브 URL을 입력해 주세요.`);
        return;
      }
    }

    try {
      const payload = {
        kind: f.kind,
        image_url: f.kind === "banner" ? f.image_path : null, // ✅ 스토리지 경로 저장
        video_url: f.kind === "youtube" ? f.video_url : null,
        link_url: f.link_url || null,
        is_active: f.is_active,
        sort_order: f.sort_order,
        placement_slug: PLACEMENT_SLUG,
        placement_slot: slot,
      };

      if (f.id) {
        const res = await fetch(`/api/admin/ads/${f.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json?.error ?? "수정 실패");
      } else {
        const res = await fetch(`/api/admin/ads`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json?.error ?? "생성 실패");
      }

      setMsg(`저장 완료 (슬롯 ${slot})`);
      await load();
    } catch (e: any) {
      setMsg(e?.message ?? "저장 실패");
    }
  };

  const onPickBannerFile = async (slot: number, file?: File | null) => {
    if (!file) return;
    setMsg(null);

    try {
      setUploadingSlot(slot);

      // ✅ 여기에서 업로드 제한을 “코드로” 조절하면 됨
      // 예) 파일 용량 제한/확장자 제한/가로세로 비율 권장 안내 등
      if (file.size > 10 * 1024 * 1024) {
        throw new Error("이미지 용량은 10MB 이하로 해주세요.");
      }
      if (!/^image\//i.test(file.type)) {
        throw new Error("이미지 파일만 업로드할 수 있어요.");
      }

      const path = await uploadBannerToStorage(slot, file);

      // ✅ 업로드 성공 → 폼에 “스토리지 경로” 세팅
      setField(slot, "image_path", path);

      setMsg(`[슬롯 ${slot}] 업로드 완료! (저장 버튼을 눌러 DB에 반영해 주세요)`);
    } catch (e: any) {
      setMsg(e?.message ?? "업로드 실패");
    } finally {
      setUploadingSlot(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl p-6">
      <div className="mb-4">
        <h1 className="text-xl font-semibold">포트폴리오 관리</h1>
        <div className="mt-1 text-sm text-neutral-600">
          상단/하단 배너는 슬롯 0/7, 유튜브는 슬롯 1~6이에요.
        </div>
      </div>

      {msg && <div className="mb-4 rounded-md border border-neutral-200 bg-white p-3 text-sm">{msg}</div>}

      {loading ? (
        <div className="text-sm text-neutral-600">불러오는 중…</div>
      ) : (
        <div className="grid gap-4">
          {SLOTS.map((s) => {
            const f = forms[s.slot];
            if (!f) return null;

            const previewUrl =
              f.kind === "banner" && f.image_path ? resolvePublicUrlFromPath(f.image_path) : "";

            return (
              <div key={s.slot} className="rounded-xl border border-neutral-200 bg-white p-4">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div className="font-medium">
                    [{s.slot}] {s.label}
                  </div>
                  <div className="text-xs text-neutral-500">
                    kind: {f.kind} / placement_slug: {PLACEMENT_SLUG}
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <label className="text-sm">
                    활성화
                    <select
                      className="mt-1 w-full rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm"
                      value={String(f.is_active)}
                      onChange={(e) => setField(s.slot, "is_active", e.target.value === "true")}
                    >
                      <option value="true">true</option>
                      <option value="false">false</option>
                    </select>
                  </label>

                  <label className="text-sm">
                    정렬(sort_order)
                    <input
                      className="mt-1 w-full rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm"
                      type="number"
                      value={f.sort_order}
                      onChange={(e) => setField(s.slot, "sort_order", Number(e.target.value))}
                    />
                  </label>

                  {f.kind === "banner" ? (
                    <div className="md:col-span-2 space-y-2">
                      <div className="text-sm font-medium">배너 이미지 업로드</div>

                      {/* ✅ “링크 입력”이 아니라 “파일 업로드” */}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => onPickBannerFile(s.slot, e.target.files?.[0])}
                        disabled={uploadingSlot === s.slot}
                        className="block w-full text-sm"
                      />

                      {/* ✅ DB에 저장될 값(스토리지 경로) */}
                      <div className="rounded-md border border-neutral-200 bg-neutral-50 p-2 text-xs text-neutral-700">
                        <div className="font-medium">저장될 스토리지 경로 (image_url)</div>
                        <div className="mt-1 break-all">{f.image_path || "(없음)"}</div>
                      </div>

                      {/* ✅ 미리보기 */}
                      {previewUrl ? (
                        <div className="overflow-hidden rounded-lg border border-neutral-200">
                          <img src={previewUrl} alt="banner preview" className="h-auto w-full" />
                        </div>
                      ) : (
                        <div className="text-xs text-neutral-500">업로드하면 미리보기가 보여요.</div>
                      )}

                      <div className="text-xs text-neutral-500">
                        {/* ✅ 여기 안내문을 코드로 적어두면 됨 */}
                        권장: 상단/하단 배너는 가로형 이미지(예: 16:9 또는 21:9)로 넣으면 보기 좋아요.
                      </div>
                    </div>
                  ) : (
                    <label className="text-sm md:col-span-2">
                      유튜브 URL
                      {/* ✅ 여기에 네가 “영상이 안 뜰 때” 안내를 코드로 적으면 됨 */}
                      {/* 예: 비공개/연령제한/삭제 영상이면 썸네일만 보일 수 있음 */}
                      <input
                        className="mt-1 w-full rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm"
                        value={f.video_url}
                        onChange={(e) => setField(s.slot, "video_url", e.target.value)}
                        placeholder="https://www.youtube.com/watch?v=VIDEO_ID 또는 https://youtu.be/VIDEO_ID"
                      />
                    </label>
                  )}

                  <label className="text-sm md:col-span-2">
                    링크 URL(선택)
                    <input
                      className="mt-1 w-full rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm"
                      value={f.link_url}
                      onChange={(e) => setField(s.slot, "link_url", e.target.value)}
                      placeholder="클릭 시 이동 링크(선택)"
                    />
                  </label>
                </div>

                <div className="mt-3 flex items-center gap-2">
                  <button
                    className="rounded-md bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-800 disabled:opacity-60"
                    onClick={() => upsertSlot(s.slot)}
                    disabled={uploadingSlot === s.slot}
                  >
                    저장
                  </button>

                  <div className="text-xs text-neutral-500">
                    {f.id ? `id=${f.id} (수정)` : "아직 없음 (생성)"}
                  </div>

                  {uploadingSlot === s.slot && <div className="text-xs text-neutral-500">업로드 중…</div>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
