"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

type AdminMe = { role: "gold" | "silver" | "bronze"; noticeboard_id: number | null } | null;

type SiteAd = {
  id: number;
  kind: "banner" | "copy" | "youtube" | "event";
  title: string | null;
  body: string | null;
  image_url: string | null;
  video_url: string | null;
  link_url: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;

  placement_slug?: string | null;
  placement_slot?: number | null;
};

type BoardBanner = {
  id: number;
  board_slug: string;
  slot: number;
  image_url: string | null;
  link_url: string | null;
  updated_at: string | null;
};

const ADS_BUCKET = "ads";

/** ✅ 고정 위치 배너 프리셋 */
const BANNER_PRESETS = [
  { title: "마이페이지 배너", board_slug: "mypage", slots: [1] as const },

  // 구인구직: 목록/우측용(1,2) + 상세용(3)
  { title: "구인구직 배너(우측 2개)", board_slug: "jobs", slots: [1, 2] as const },
  { title: "구인구직 상세 배너(우측 1개)", board_slug: "jobs", slots: [3] as const },

  // 커뮤니티: 상단/목록용(community)과 상세용(community_detail) 분리
  { title: "커뮤니티 배너(상단/목록 우측 2개)", board_slug: "community", slots: [1, 2] as const },
  { title: "커뮤니티 상세 배너(우측 2개)", board_slug: "community_detail", slots: [1, 2] as const },
] as const;

function safeSlug(v: string) {
  return (v ?? "").trim().replace(/[^0-9A-Za-z._-]/g, "_") || "common";
}
function safeSlot(v: number | null | undefined) {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.floor(n);
}
function formatDateTime(v?: string | null) {
  if (!v) return "없음";
  try {
    return new Date(v).toLocaleString("ko-KR");
  } catch {
    return String(v);
  }
}

export default function AdminAdsPage() {
  const [me, setMe] = useState<AdminMe>(null);
  const [loadingMe, setLoadingMe] = useState(true);

  const isGold = me?.role === "gold";

  // =========
  // 배너(board_banners) 상태
  // =========
  const [bannersLoading, setBannersLoading] = useState(false);
  const [banners, setBanners] = useState<BoardBanner[]>([]);
  const bannerMap = useMemo(() => {
    const m: Record<string, BoardBanner> = {};
    for (const b of banners) m[`${b.board_slug}__${Number(b.slot)}`] = b;
    return m;
  }, [banners]);

  // 슬롯별 폼
  const [bannerForm, setBannerForm] = useState<Record<string, { image_url: string; link_url: string; isSaving: boolean }>>(
    {}
  );

  // =========
  // site_ads 상태 (기존 유지)
  // =========
  const [ads, setAds] = useState<SiteAd[]>([]);
  const [adsLoading, setAdsLoading] = useState(false);
  const [adsOpen, setAdsOpen] = useState(false);

  // 새 광고 만들기 (site_ads)
  const [newAdKind, setNewAdKind] = useState<SiteAd["kind"]>("banner");
  const [newAdTitle, setNewAdTitle] = useState("새 광고");
  const [newAdActive, setNewAdActive] = useState(true);
  const [newAdSort, setNewAdSort] = useState(0);
  const [newAdSlug, setNewAdSlug] = useState("");
  const [newAdSlot, setNewAdSlot] = useState<number>(1);

  // =========
  // 권한 로드
  // =========
  useEffect(() => {
    let mounted = true;
    (async () => {
      setLoadingMe(true);
      const res = await fetch("/api/admin/me", { cache: "no-store" }).catch(() => null);
      const json = await res?.json().catch(() => ({}));
      if (!mounted) return;

      if (res?.ok) setMe((json?.admin ?? null) as AdminMe);
      else setMe(null);

      setLoadingMe(false);
    })();

    return () => {
      mounted = false;
    };
  }, []);

  // =========
  // board_banners 로드
  // =========
  const loadBanners = async () => {
    setBannersLoading(true);
    try {
      const slugs = Array.from(new Set(BANNER_PRESETS.map((p) => p.board_slug)));
      const { data, error } = await supabase
        .from("board_banners")
        .select("id, board_slug, slot, image_url, link_url, updated_at")
        .in("board_slug", slugs)
        .order("board_slug", { ascending: true })
        .order("slot", { ascending: true });

      if (error) throw error;

      const list = (data ?? []) as BoardBanner[];
      setBanners(list);

      // 폼에 반영
      setBannerForm((prev) => {
        const next = { ...prev };
        for (const group of BANNER_PRESETS) {
          for (const slot of group.slots) {
            const key = `${group.board_slug}__${slot}`;
            const row = list.find((x) => x.board_slug === group.board_slug && Number(x.slot) === Number(slot));
            next[key] = {
              image_url: row?.image_url ?? "",
              link_url: row?.link_url ?? "",
              isSaving: false,
            };
          }
        }
        return next;
      });
    } catch (e) {
      console.error("board_banners fetch error:", e);
      setBanners([]);
    } finally {
      setBannersLoading(false);
    }
  };

  // =========
  // site_ads 로드
  // =========
  const loadAds = async () => {
    setAdsLoading(true);
    const res = await fetch("/api/admin/ads", { cache: "no-store" }).catch(() => null);
    const json = await res?.json().catch(() => ({}));
    if (res?.ok) setAds((json?.ads ?? []) as SiteAd[]);
    else setAds([]);
    setAdsLoading(false);
  };

  useEffect(() => {
    if (!loadingMe && isGold) {
      loadBanners();
      loadAds();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadingMe, isGold]);

  // =========
  // Storage 업로드 → public URL
  // =========
  const uploadBannerImage = async (file: File, boardSlug: string, slot: number) => {
    const slug = safeSlug(boardSlug);
    const slotStr = `slot-${safeSlot(slot)}`;
    const safeName = (file.name || "image").replace(/[^0-9A-Za-z._-]/g, "_");
    const path = `banners/${slug}/${slotStr}/${Date.now()}_${Math.random().toString(16).slice(2)}_${safeName}`;

    const { error: upErr } = await supabase.storage.from(ADS_BUCKET).upload(path, file, {
      upsert: true,
      cacheControl: "3600",
      contentType: file.type || "application/octet-stream",
    });
    if (upErr) throw new Error(upErr.message);

    const { data } = supabase.storage.from(ADS_BUCKET).getPublicUrl(path);
    const url = data?.publicUrl ?? "";
    if (!url) throw new Error("publicUrl을 만들 수 없어요.");

    return url;
  };

  // =========
  // board_banners 업서트
  // =========
  const saveBannerSlot = async (board_slug: string, slot: number) => {
    const key = `${board_slug}__${slot}`;
    const f = bannerForm[key];
    if (!f) return;

    const img = (f.image_url ?? "").trim();
    const link = (f.link_url ?? "").trim();

    if (!img) return alert("이미지를 등록해 주세요.");

    setBannerForm((prev) => ({ ...prev, [key]: { ...prev[key], isSaving: true } }));
    try {
      const existing = banners.find((b) => b.board_slug === board_slug && Number(b.slot) === Number(slot)) ?? null;

      if (existing) {
        const { error } = await supabase
          .from("board_banners")
          .update({ image_url: img, link_url: link ? link : null })
          .eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("board_banners").insert([
          { board_slug, slot, image_url: img, link_url: link ? link : null },
        ]);
        if (error) throw error;
      }

      await loadBanners();
    } catch (e: any) {
      alert(e?.message ?? "저장 실패");
    } finally {
      setBannerForm((prev) => ({ ...prev, [key]: { ...prev[key], isSaving: false } }));
    }
  };

  // =========
  // site_ads CRUD (기존 로직 유지)
  // =========
  const createAd = async () => {
    const payload: any = {
      kind: newAdKind,
      title: (newAdTitle ?? "").trim() || "새 광고",
      is_active: !!newAdActive,
      sort_order: Number(newAdSort || 0),
    };

    const slug = (newAdSlug ?? "").trim();
    if (slug) payload.placement_slug = slug;
    const slot = Number(newAdSlot);
    if (Number.isFinite(slot) && slot >= 1) payload.placement_slot = Math.floor(slot);

    const res = await fetch("/api/admin/ads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(() => null);

    if (res?.ok) await loadAds();
    else alert((await res?.json().catch(() => ({})))?.error ?? "생성 실패");
  };

  const patchAd = async (id: number, patch: Partial<SiteAd> | any) => {
    const res = await fetch(`/api/admin/ads/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    }).catch(() => null);

    if (res?.ok) await loadAds();
    else alert((await res?.json().catch(() => ({})))?.error ?? "수정 실패");
  };

  const deleteAd = async (id: number) => {
    if (!confirm("삭제할까요?")) return;
    const res = await fetch(`/api/admin/ads/${id}`, { method: "DELETE" }).catch(() => null);
    if (res?.ok) await loadAds();
    else alert((await res?.json().catch(() => ({})))?.error ?? "삭제 실패");
  };

  if (loadingMe) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-10">
        <div className="text-sm text-neutral-600">권한 확인 중…</div>
      </main>
    );
  }

  if (!isGold) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-10">
        <div className="mb-4 text-xl font-semibold">광고/배너 관리</div>
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 text-sm text-neutral-700">
          골드 운영자만 접근할 수 있어요.
        </div>
        <div className="mt-4">
          <Link href="/admin" className="text-sm underline">
            운영자 홈으로
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs text-neutral-500">
            <Link href="/admin" className="hover:underline">
              운영자
            </Link>{" "}
            / 광고·배너 관리
          </div>
          <h1 className="mt-2 text-2xl font-semibold">광고·배너 관리</h1>
          <div className="mt-1 text-sm text-neutral-600">
            상단은 고정 위치 배너(board_banners), 하단은 범용 광고(site_ads)를 관리해요
          </div>
        </div>

        <div className="flex gap-2">
          <Link
            href="/admin"
            className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
          >
            운영자 홈
          </Link>
        </div>
      </div>

      {/* ✅ 1) 고정 위치 배너 */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-lg font-semibold">배너 위치 관리</div>
            <div className="mt-1 text-sm text-neutral-600">페이지별 슬롯(board_slug/slot)을 바로 편집해요</div>
          </div>
          <button
            type="button"
            onClick={loadBanners}
            className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
          >
            새로고침
          </button>
        </div>

        {bannersLoading ? (
          <div className="text-sm text-neutral-600">불러오는 중…</div>
        ) : (
          <div className="space-y-6">
            {BANNER_PRESETS.map((group) => (
              <div key={`${group.title}-${group.board_slug}`} className="rounded-2xl border border-neutral-200 p-4 space-y-3">
                <div>
                  <div className="text-sm font-semibold">{group.title}</div>
                  <div className="mt-1 text-xs text-neutral-500">
                    board_slug = <b>{group.board_slug}</b>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {group.slots.map((slot) => {
                    const key = `${group.board_slug}__${slot}`;
                    const f = bannerForm[key] ?? { image_url: "", link_url: "", isSaving: false };
                    const row = bannerMap[key] ?? null;

                    return (
                      <div key={key} className="rounded-2xl border border-neutral-200 p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="text-sm font-semibold">슬롯 {slot}</div>
                          <div className="text-[11px] text-neutral-500">마지막 반영: {formatDateTime(row?.updated_at)}</div>
                        </div>

                        <div className="aspect-[16/10] overflow-hidden rounded-xl border border-neutral-200 bg-neutral-50">
                          {f.image_url ? (
                            // 깔끔: object-cover / 절대 안자름: object-contain
                            // 필요하면 여기만 object-contain으로 바꾸면 전체 통일됨
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={f.image_url} alt={`${group.board_slug}-${slot}`} className="h-full w-full object-cover" />
                          ) : (
                            <div className="flex h-full items-center justify-center text-xs text-neutral-500">이미지 없음</div>
                          )}
                        </div>

                        <div className="space-y-2">
                          <label className="block text-sm">
                            <div className="mb-1 text-xs text-neutral-600">이미지 URL</div>
                            <input
                              className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm"
                              value={f.image_url}
                              onChange={(e) =>
                                setBannerForm((prev) => ({
                                  ...prev,
                                  [key]: { ...prev[key], image_url: e.target.value },
                                }))
                              }
                              placeholder="업로드하면 자동 입력돼요"
                            />
                          </label>

                          <label className="block text-sm">
                            <div className="mb-1 text-xs text-neutral-600">클릭 시 이동 링크(선택)</div>
                            <input
                              className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm"
                              value={f.link_url}
                              onChange={(e) =>
                                setBannerForm((prev) => ({
                                  ...prev,
                                  [key]: { ...prev[key], link_url: e.target.value },
                                }))
                              }
                              placeholder="예: /events 또는 https://..."
                            />
                          </label>

                          <label className="block text-sm">
                            <div className="mb-1 text-xs text-neutral-600">이미지 업로드 (Storage: {ADS_BUCKET})</div>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={async (e) => {
                                const input = e.currentTarget;
                                const file = input.files?.[0];
                                if (!file) return;
                                try {
                                  const url = await uploadBannerImage(file, group.board_slug, slot);
                                  setBannerForm((prev) => ({
                                    ...prev,
                                    [key]: { ...prev[key], image_url: url },
                                  }));
                                } catch (err: any) {
                                  alert(err?.message ?? "업로드 실패");
                                } finally {
                                  input.value = "";
                                }
                              }}
                              className="block w-full text-xs"
                            />
                            <div className="mt-1 text-[11px] text-neutral-500">업로드 → public URL 생성 → image_url에 자동 입력돼요</div>
                          </label>

                          <div className="flex justify-end pt-1">
                            <button
                              type="button"
                              disabled={f.isSaving}
                              onClick={() => saveBannerSlot(group.board_slug, slot)}
                              className="rounded-md bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-800 disabled:opacity-50"
                            >
                              {f.isSaving ? "저장 중…" : "저장"}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ✅ 2) 범용 광고(site_ads) — 접기/펼치기 */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-lg font-semibold">범용 광고/홍보 소재(site_ads)</div>
            <div className="mt-1 text-sm text-neutral-600">특정 위치에 꽂아 쓰는 타입(배너/문구/유튜브/이벤트)용 소재들을 관리해요</div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAdsOpen((v) => !v)}
              className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
            >
              {adsOpen ? "접기" : "펼치기"}
            </button>
            <button
              type="button"
              onClick={loadAds}
              className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
            >
              새로고침
            </button>
          </div>
        </div>

        {!adsOpen ? (
          <div className="text-sm text-neutral-500">접혀 있어요. “펼치기”를 누르면 편집할 수 있어요.</div>
        ) : (
          <>
            <div className="rounded-2xl border border-neutral-200 p-4 space-y-3">
              <div className="text-sm font-semibold">새 광고 만들기</div>
              <div className="grid gap-3 md:grid-cols-2">
                <label className="text-sm">
                  <div className="mb-1 text-xs text-neutral-600">kind</div>
                  <select
                    className="w-full rounded-md border border-neutral-200 px-3 py-2"
                    value={newAdKind}
                    onChange={(e) => setNewAdKind(e.target.value as any)}
                  >
                    <option value="banner">banner</option>
                    <option value="copy">copy</option>
                    <option value="youtube">youtube</option>
                    <option value="event">event</option>
                  </select>
                </label>

                <label className="text-sm">
                  <div className="mb-1 text-xs text-neutral-600">정렬(sort_order)</div>
                  <input
                    className="w-full rounded-md border border-neutral-200 px-3 py-2"
                    value={String(newAdSort)}
                    onChange={(e) => setNewAdSort(Number(e.target.value || 0))}
                    inputMode="numeric"
                  />
                </label>

                <label className="text-sm md:col-span-2">
                  <div className="mb-1 text-xs text-neutral-600">제목(title)</div>
                  <input
                    className="w-full rounded-md border border-neutral-200 px-3 py-2"
                    value={newAdTitle}
                    onChange={(e) => setNewAdTitle(e.target.value)}
                    placeholder="새 광고"
                  />
                </label>

                <label className="text-sm">
                  <div className="mb-1 text-xs text-neutral-600">placement_slug (선택)</div>
                  <input
                    className="w-full rounded-md border border-neutral-200 px-3 py-2"
                    value={newAdSlug}
                    onChange={(e) => setNewAdSlug(e.target.value)}
                    placeholder="예: mypage / jobs / home ..."
                  />
                </label>

                <label className="text-sm">
                  <div className="mb-1 text-xs text-neutral-600">placement_slot (선택)</div>
                  <input
                    className="w-full rounded-md border border-neutral-200 px-3 py-2"
                    value={String(newAdSlot)}
                    onChange={(e) => setNewAdSlot(Number(e.target.value || 1))}
                    inputMode="numeric"
                  />
                </label>

                <label className="flex items-center gap-2 text-sm md:col-span-2">
                  <input type="checkbox" checked={newAdActive} onChange={(e) => setNewAdActive(e.target.checked)} />
                  활성화(is_active)
                </label>

                <div className="md:col-span-2">
                  <button type="button" onClick={createAd} className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-semibold text-white">
                    + 새 광고 생성
                  </button>
                </div>
              </div>
            </div>

            {adsLoading ? (
              <div className="text-sm text-neutral-600">불러오는 중…</div>
            ) : ads.length === 0 ? (
              <div className="text-sm text-neutral-600">등록된 광고가 없어요.</div>
            ) : (
              <div className="space-y-4">
                {ads.map((a) => (
                  <div key={a.id} className="rounded-2xl border border-neutral-200 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm font-semibold">#{a.id}</div>
                      <button
                        type="button"
                        onClick={() => deleteAd(a.id)}
                        className="rounded-md border border-red-200 bg-white px-3 py-2 text-sm text-red-700 hover:bg-red-50"
                      >
                        삭제
                      </button>
                    </div>

                    <div className="mt-3 grid gap-3 md:grid-cols-2">
                      <label className="text-sm">
                        <div className="mb-1 text-xs text-neutral-600">kind</div>
                        <select
                          className="w-full rounded-md border border-neutral-200 px-3 py-2"
                          value={a.kind}
                          onChange={(e) => patchAd(a.id, { kind: e.target.value as any })}
                        >
                          <option value="banner">banner</option>
                          <option value="copy">copy</option>
                          <option value="youtube">youtube</option>
                          <option value="event">event</option>
                        </select>
                      </label>

                      <label className="text-sm">
                        <div className="mb-1 text-xs text-neutral-600">정렬(sort_order)</div>
                        <input
                          className="w-full rounded-md border border-neutral-200 px-3 py-2"
                          value={a.sort_order}
                          onChange={(e) => patchAd(a.id, { sort_order: Number(e.target.value || 0) })}
                        />
                      </label>

                      <label className="text-sm md:col-span-2">
                        <div className="mb-1 text-xs text-neutral-600">제목(title)</div>
                        <input
                          className="w-full rounded-md border border-neutral-200 px-3 py-2"
                          value={a.title ?? ""}
                          onChange={(e) => patchAd(a.id, { title: e.target.value })}
                        />
                      </label>

                      <label className="text-sm">
                        <div className="mb-1 text-xs text-neutral-600">placement_slug (선택)</div>
                        <input
                          className="w-full rounded-md border border-neutral-200 px-3 py-2"
                          value={(a.placement_slug ?? "") as any}
                          onChange={(e) => patchAd(a.id, { placement_slug: e.target.value } as any)}
                        />
                      </label>

                      <label className="text-sm">
                        <div className="mb-1 text-xs text-neutral-600">placement_slot (선택)</div>
                        <input
                          className="w-full rounded-md border border-neutral-200 px-3 py-2"
                          value={String((a.placement_slot as any) ?? "")}
                          onChange={(e) => patchAd(a.id, { placement_slot: Number(e.target.value || 1) } as any)}
                          inputMode="numeric"
                        />
                      </label>

                      <label className="text-sm md:col-span-2">
                        <div className="mb-1 text-xs text-neutral-600">문구(body)</div>
                        <textarea
                          className="w-full rounded-md border border-neutral-200 px-3 py-2"
                          rows={3}
                          value={a.body ?? ""}
                          onChange={(e) => patchAd(a.id, { body: e.target.value })}
                        />
                      </label>

                      <label className="text-sm md:col-span-2">
                        <div className="mb-1 text-xs text-neutral-600">이미지 URL(image_url)</div>
                        <input
                          className="w-full rounded-md border border-neutral-200 px-3 py-2"
                          value={a.image_url ?? ""}
                          onChange={(e) => patchAd(a.id, { image_url: e.target.value })}
                        />
                      </label>

                      <label className="text-sm md:col-span-2">
                        <div className="mb-1 text-xs text-neutral-600">유튜브/영상 URL(video_url)</div>
                        <input
                          className="w-full rounded-md border border-neutral-200 px-3 py-2"
                          value={a.video_url ?? ""}
                          onChange={(e) => patchAd(a.id, { video_url: e.target.value })}
                        />
                      </label>

                      <label className="text-sm md:col-span-2">
                        <div className="mb-1 text-xs text-neutral-600">바로가기 링크(link_url)</div>
                        <input
                          className="w-full rounded-md border border-neutral-200 px-3 py-2"
                          value={a.link_url ?? ""}
                          onChange={(e) => patchAd(a.id, { link_url: e.target.value })}
                        />
                      </label>

                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={a.is_active}
                          onChange={(e) => patchAd(a.id, { is_active: e.target.checked })}
                        />
                        활성화(is_active)
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </section>
    </main>
  );
}
