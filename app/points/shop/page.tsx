// app/points/shop/page.tsx
"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

type ProductKind = "text_promo" | "video_promo" | "banner_promo";

type ProductRow = {
  id: number;
  kind: ProductKind;
  name: string;
  description: string | null;
  price_points: number;
};

type SlotRow = {
  slot_id: number;
  starts_at: string;
  ends_at: string;
  capacity: number;
  used: number;
};

function kindLabel(kind: ProductKind) {
  switch (kind) {
    case "text_promo":
      return "문구 홍보 신청";
    case "video_promo":
      return "영상 홍보 신청";
    case "banner_promo":
      return "배너 홍보 신청 (사용 안 함 - 신청 x)";
    default:
      return kind;
  }
}

/** =========================
 *  KST helpers (Asia/Seoul)
 *  - 조회 범위(from/to)를 무조건 KST 00:00 기준으로 생성
 *  - 표시도 KST 고정
 * ========================= */
const KST_TZ = "Asia/Seoul";

function kstYmdOf(date = new Date()) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: KST_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = fmt.formatToParts(date);
  const y = parts.find((p) => p.type === "year")?.value ?? "1970";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return { y, m, d };
}

function addDaysKstYmd(base: { y: string; m: string; d: string }, addDays: number) {
  // base는 KST의 YYYY-MM-DD. +09:00 기준 Date로 만든 뒤 addDays 적용
  const dt = new Date(`${base.y}-${base.m}-${base.d}T00:00:00+09:00`);
  dt.setDate(dt.getDate() + addDays);
  return kstYmdOf(dt);
}

function kstIsoAt(ymd: { y: string; m: string; d: string }, hh = 0, mm = 0, ss = 0) {
  const H = String(hh).padStart(2, "0");
  const M = String(mm).padStart(2, "0");
  const S = String(ss).padStart(2, "0");
  return new Date(`${ymd.y}-${ymd.m}-${ymd.d}T${H}:${M}:${S}+09:00`).toISOString();
}

function fmtDateTimeKst(v: string) {
  try {
    return new Date(v).toLocaleString("ko-KR", { timeZone: KST_TZ });
  } catch {
    return v;
  }
}

function toDateKeyKst(iso: string) {
  try {
    return new Date(iso).toLocaleDateString("ko-KR", { timeZone: KST_TZ });
  } catch {
    return iso.slice(0, 10);
  }
}

function fmtTimeOnlyKst(iso: string) {
  try {
    return new Date(iso).toLocaleTimeString("ko-KR", {
      timeZone: KST_TZ,
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export default function PointShopPage() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [err, setErr] = useState<string | null>(null);

  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<ProductRow | null>(null);

  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slots, setSlots] = useState<SlotRow[]>([]);
  const [slotId, setSlotId] = useState<number | null>(null);

  // ✅ 날짜 선택(카테고리)
  const [selectedDateKey, setSelectedDateKey] = useState<string>("");

  // 공통 입력
  const [note, setNote] = useState("");

  // 문구 홍보
  const [promoText, setPromoText] = useState("");
  const [promoLink, setPromoLink] = useState("");

  // 영상 홍보
  const [videoUrl, setVideoUrl] = useState("");
  const [videoRelation, setVideoRelation] = useState("");

  // 배너 홍보
  const [bannerImageUrl, setBannerImageUrl] = useState("");
  const [bannerDesc, setBannerDesc] = useState("");
  const [bannerLink, setBannerLink] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  // 로그인 체크
  useEffect(() => {
    let mounted = true;

    const init = async () => {
      const { data } = await supabase.auth.getSession();
      if (!mounted) return;

      const uid = data.session?.user?.id ?? null;
      setIsLoggedIn(!!uid);
      setCheckingAuth(false);

      const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
        if (!mounted) return;
        setIsLoggedIn(!!(session?.user?.id ?? null));
      });

      return () => sub.subscription.unsubscribe();
    };

    let cleanup: undefined | (() => void);
    init().then((fn) => (cleanup = fn));

    return () => {
      mounted = false;
      cleanup?.();
    };
  }, []);

  // 상품 로드
  useEffect(() => {
    let mounted = true;

    (async () => {
      setLoading(true);
      setErr(null);

      const { data, error } = await supabase
        .from("point_shop_products")
        .select("id,kind,name,description,price_points")
        .eq("is_active", true)
        .order("id", { ascending: true });

      if (!mounted) return;

      if (error) {
        console.error("point_shop_products fetch error:", error);
        setErr("상품을 불러오지 못했어요.");
        setProducts([]);
      } else {
        setProducts((data ?? []) as ProductRow[]);
      }

      setLoading(false);
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const resetForm = () => {
    setSlotId(null);
    setSlots([]);
    setSelectedDateKey("");
    setNote("");

    setPromoText("");
    setPromoLink("");

    setVideoUrl("");
    setVideoRelation("");

    setBannerImageUrl("");
    setBannerDesc("");
    setBannerLink("");
  };

  // ✅ 신청 모달 열기 + 슬롯 로드 (product_id 기반)
  // ✅ KST 기준 "오늘+3일 00:00 ~ 오늘+8일 00:00" 범위만 보여주기 (즉 +7일 23:59까지 포함)
  const openApply = async (p: ProductRow) => {
    setSelected(p);
    setOpen(true);
    resetForm();
    setToast(null);

    setSlotsLoading(true);

    // ✅ KST 기준 날짜 범위 생성
    const base = kstYmdOf(new Date());
    const fromYmd = addDaysKstYmd(base, 3);
    const toYmd = addDaysKstYmd(base, 8);

    const fromIso = kstIsoAt(fromYmd, 0, 0, 0);
    const toIso = kstIsoAt(toYmd, 0, 0, 0);

    const { data, error } = await supabase.rpc("rpc_point_shop_slots", {
      p_product_id: p.id,
      p_from: fromIso,
      p_to: toIso,
    });

    if (error) {
      console.error("rpc_point_shop_slots error:", error);
      setSlots([]);
      setToast({ type: "err", msg: error.message ?? "시간대를 불러오지 못했어요." });
      setSlotsLoading(false);
      return;
    }

    const list = (data ?? []) as SlotRow[];
    setSlots(list);

    // ✅ 날짜 목록 첫 값 자동 선택 (KST 기준)
    const keys = Array.from(new Set(list.map((s) => toDateKeyKst(s.starts_at))));
    setSelectedDateKey(keys[0] ?? "");
    setSlotsLoading(false);
  };

  // 날짜 목록 (KST 기준)
  const dateKeys = useMemo(() => {
    return Array.from(new Set(slots.map((s) => toDateKeyKst(s.starts_at))));
  }, [slots]);

  // 선택한 날짜의 슬롯만 (KST 기준)
  const slotsOfSelectedDate = useMemo(() => {
    if (!selectedDateKey) return [];
    return slots.filter((s) => toDateKeyKst(s.starts_at) === selectedDateKey);
  }, [slots, selectedDateKey]);

  const onSubmit = async () => {
    if (!isLoggedIn) {
      setToast({ type: "err", msg: "로그인이 필요해요." });
      return;
    }
    if (!selected) return;

    if (!selectedDateKey) {
      setToast({ type: "err", msg: "날짜를 선택해 주세요." });
      return;
    }
    if (!slotId) {
      setToast({ type: "err", msg: "시간대를 선택해 주세요." });
      return;
    }

    const payload: any = { note };

    if (selected.kind === "text_promo") {
      if (!promoText.trim()) return setToast({ type: "err", msg: "홍보 문구를 입력해 주세요." });
      if (!promoLink.trim()) return setToast({ type: "err", msg: "클릭 시 이동 링크를 입력해 주세요." });
      payload.text = promoText.trim();
      payload.link = promoLink.trim();
    }

    if (selected.kind === "video_promo") {
      if (!videoUrl.trim()) return setToast({ type: "err", msg: "영상 링크를 입력해 주세요." });
      if (!videoRelation.trim()) return setToast({ type: "err", msg: "본인 채널/팬/관계를 입력해 주세요." });
      payload.video_url = videoUrl.trim();
      payload.relation = videoRelation.trim();
    }

    if (selected.kind === "banner_promo") {
      if (!bannerImageUrl.trim()) return setToast({ type: "err", msg: "배너 이미지 URL을 입력해 주세요." });
      if (!bannerDesc.trim()) return setToast({ type: "err", msg: "배너 설명을 입력해 주세요." });
      payload.image_url = bannerImageUrl.trim();
      payload.description = bannerDesc.trim();
      if (bannerLink.trim()) payload.link = bannerLink.trim();
    }

    setSubmitting(true);
    setToast(null);

    const { error } = await supabase.rpc("rpc_point_shop_apply", {
      p_product_id: selected.id,
      p_slot_id: slotId,
      p_payload: payload,
    });

    setSubmitting(false);

    if (error) {
      console.error("rpc_point_shop_apply error:", error);
      setToast({ type: "err", msg: error.message ?? "신청에 실패했어요." });
      return;
    }

    setToast({ type: "ok", msg: "신청이 접수됐어요! (검토중)" });
    setOpen(false);
  };

  if (!checkingAuth && !isLoggedIn) {
    return (
      <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
        <div className="text-lg font-semibold">포인트 상점</div>
        <div className="mt-2 text-sm text-neutral-600">로그인 후 이용할 수 있어요.</div>
        <Link
          href="/login"
          className="mt-4 inline-block rounded-md bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-800"
        >
          로그인
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="text-lg font-semibold">포인트 상점</div>
          <div className="mt-1 text-sm text-neutral-600">포인트로 홍보 신청을 할 수 있어요.</div>
          <div className="mt-1 text-xs text-neutral-500">신청 가능한 시간대는 오늘 기준 3~7일 사이만 보여줘요.</div>
        </div>

        <Link
          href="/points/shop/my"
          className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
        >
          내 신청 보기
        </Link>
      </div>

      {toast && (
        <div
          className={`rounded-xl border p-3 text-sm ${
            toast.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {toast.msg}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 text-sm text-neutral-600 shadow-sm">
          불러오는 중…
        </div>
      ) : err ? (
        <div className="rounded-2xl border border-red-200 bg-white p-5 text-sm text-red-600 shadow-sm">{err}</div>
      ) : products.length === 0 ? (
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 text-sm text-neutral-600 shadow-sm">
          등록된 상품이 없어요.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {products.map((p) => (
            <div key={p.id} className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
              <div className="text-sm font-semibold">{kindLabel(p.kind)}</div>
              <div className="mt-1 text-xs text-neutral-500">{p.name}</div>
              {p.description && <div className="mt-2 text-sm text-neutral-700 whitespace-pre-wrap">{p.description}</div>}

              <div className="mt-4 flex items-center justify-between">
                <div className="text-sm text-neutral-700">
                  가격 <span className="font-semibold text-neutral-900">{p.price_points}P</span>
                </div>
                <button
                  type="button"
                  onClick={() => openApply(p)}
                  className="rounded-md bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-800"
                >
                  신청하기
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 신청 모달 */}
      {open && selected && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-neutral-100 px-5 py-4">
              <div>
                <div className="text-sm font-semibold">{kindLabel(selected.kind)}</div>
                <div className="mt-1 text-xs text-neutral-500">가격: {selected.price_points}P / 신청 즉시 차감</div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
              >
                닫기
              </button>
            </div>

            <div className="px-5 py-4 space-y-4">
              {/* ✅ 날짜 선택 + 시간 선택(카테고리형) */}
              <div>
                <div className="text-sm font-semibold">날짜/시간 선택</div>
                <div className="mt-1 text-xs text-neutral-500">
                  검토중 + 승인된 신청 모두 정원에 포함돼요. (표시 범위: 오늘 기준 3~7일)
                </div>

                {slotsLoading ? (
                  <div className="mt-3 text-sm text-neutral-600">시간대 불러오는 중…</div>
                ) : slots.length === 0 ? (
                  <div className="mt-3 text-sm text-neutral-600">현재 신청 가능한 시간대가 없어요.</div>
                ) : (
                  <div className="mt-3 space-y-3">
                    {/* 날짜 드롭다운 */}
                    <div className="grid gap-2">
                      <div className="text-xs font-semibold text-neutral-600">날짜</div>
                      <select
                        value={selectedDateKey}
                        onChange={(e) => {
                          setSelectedDateKey(e.target.value);
                          setSlotId(null);
                        }}
                        className="w-full rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm"
                      >
                        {dateKeys.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* 선택 날짜의 시간 버튼만 */}
                    <div className="grid gap-2">
                      <div className="text-xs font-semibold text-neutral-600">시간</div>
                      <div className="flex flex-wrap gap-2">
                        {slotsOfSelectedDate.map((s) => {
                          const full = s.used >= s.capacity;
                          const active = slotId === s.slot_id;

                          return (
                            <button
                              key={s.slot_id}
                              type="button"
                              disabled={full}
                              onClick={() => setSlotId(s.slot_id)}
                              className={`rounded-md border px-3 py-2 text-xs ${
                                full
                                  ? "cursor-not-allowed border-neutral-200 bg-neutral-100 text-neutral-400"
                                  : active
                                  ? "border-neutral-900 bg-neutral-900 text-white"
                                  : "border-neutral-200 bg-white hover:bg-neutral-50"
                              }`}
                              title={`${fmtDateTimeKst(s.starts_at)} ~ ${fmtDateTimeKst(s.ends_at)} / ${s.used}/${s.capacity}`}
                            >
                              {fmtTimeOnlyKst(s.starts_at)} ~ {fmtTimeOnlyKst(s.ends_at)}{" "}
                              <span className={`${full ? "text-neutral-400" : "text-neutral-500"}`}>
                                ({s.used}/{s.capacity})
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* 상품별 폼 */}
              {selected.kind === "text_promo" && (
                <div className="space-y-3">
                  <div className="text-sm font-semibold">신청 내용</div>
                  <div className="grid gap-2">
                    <input
                      value={promoText}
                      onChange={(e) => setPromoText(e.target.value)}
                      placeholder="홍보 문구"
                      className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm"
                    />
                    <input
                      value={promoLink}
                      onChange={(e) => setPromoLink(e.target.value)}
                      placeholder="클릭 시 이동 링크"
                      className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              )}

              {selected.kind === "video_promo" && (
                <div className="space-y-3">
                  <div className="text-sm font-semibold">신청 내용</div>
                  <div className="grid gap-2">
                    <input
                      value={videoUrl}
                      onChange={(e) => setVideoUrl(e.target.value)}
                      placeholder="영상 링크 (풀영상만 적용 됩니다. / 쇼츠 불가능 - 쇼츠 링크는 거절 사유)"
                      className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm"
                    />
                    <input
                      value={videoRelation}
                      onChange={(e) => setVideoRelation(e.target.value)}
                      placeholder="해당 채널 관계(본인/팬/기타)"
                      className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              )}

              {selected.kind === "banner_promo" && (
                <div className="space-y-3">
                  <div className="text-sm font-semibold">신청 내용</div>
                  <div className="grid gap-2">
                    <input
                      value={bannerImageUrl}
                      onChange={(e) => setBannerImageUrl(e.target.value)}
                      placeholder="배너 이미지 URL (업로드 붙이기 전 임시)"
                      className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm"
                    />
                    <input
                      value={bannerDesc}
                      onChange={(e) => setBannerDesc(e.target.value)}
                      placeholder="배너 설명"
                      className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm"
                    />
                    <input
                      value={bannerLink}
                      onChange={(e) => setBannerLink(e.target.value)}
                      placeholder="(선택) 클릭 시 이동 링크"
                      className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              )}

              {/* 공통 메모 */}
              <div className="space-y-2">
                <div className="text-sm font-semibold">추가 요청(선택)</div>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="운영자에게 남길 메모"
                  className="min-h-[90px] w-full rounded-md border border-neutral-200 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-neutral-100 px-5 py-4">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
              >
                취소
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={onSubmit}
                className="rounded-md bg-neutral-900 px-4 py-2 text-sm text-white hover:bg-neutral-800 disabled:opacity-60"
              >
                {submitting ? "신청 중…" : "신청하기(즉시 차감)"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
