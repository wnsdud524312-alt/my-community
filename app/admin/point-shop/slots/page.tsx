"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

type PointShopKind = "text_promo" | "video_promo" | "banner_promo";

type SlotRow = {
  id: number;
  kind: PointShopKind;
  starts_at: string;
  ends_at: string;
  capacity: number;
  is_active: boolean;
};

type ProductRow = {
  id: number;
  kind: PointShopKind;
  name: string;
  price_points: number;
  default_capacity?: number | null;
};

async function getAccessToken() {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

async function readJson(res: Response) {
  try {
    return await res.json();
  } catch {
    return {};
  }
}

const KIND_LABEL: Record<PointShopKind, string> = {
  text_promo: "text_promo (문구 홍보)",
  video_promo: "video_promo (영상 홍보)",
  banner_promo: "banner_promo (배너 홍보)",
};

/** =========================
 *  KST helpers (display only)
 *  ========================= */
const KST_TZ = "Asia/Seoul";

function fmtKstRange(startsAt: string, endsAt: string) {
  // 예: 2025. 12. 28. 오전 3:00 ~ 오전 4:00
  try {
    const start = new Date(startsAt);
    const end = new Date(endsAt);

    const startStr = start.toLocaleString("ko-KR", { timeZone: KST_TZ });
    const endStr = end.toLocaleTimeString("ko-KR", {
      timeZone: KST_TZ,
      hour: "2-digit",
      minute: "2-digit",
    });

    return `${startStr} ~ ${endStr}`;
  } catch {
    return `${startsAt} ~ ${endsAt}`;
  }
}

function fmtKstDateTime(v: string) {
  try {
    return new Date(v).toLocaleString("ko-KR", { timeZone: KST_TZ });
  } catch {
    return v;
  }
}

export default function AdminPointShopSlotsPage() {
  const [slots, setSlots] = useState<SlotRow[]>([]);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [loading, setLoading] = useState(true);

  // 상단 전체 수정
  const [bulkKind, setBulkKind] = useState<PointShopKind>("text_promo");
  const [bulkCapacity, setBulkCapacity] = useState<number>(1);
  const [bulkPricePoints, setBulkPricePoints] = useState<number>(0);

  // ✅ 시간대 자동 추가
  const [genDays, setGenDays] = useState<number>(7);
  const [genLoading, setGenLoading] = useState(false);

  const productByKind = useMemo(() => {
    const m = new Map<PointShopKind, ProductRow>();
    products.forEach((p) => m.set(p.kind, p));
    return m;
  }, [products]);

  const load = async () => {
    setLoading(true);

    const { data: slotData, error: slotErr } = await supabase
      .from("point_shop_time_slots")
      .select("id, kind, starts_at, ends_at, capacity, is_active")
      .order("starts_at", { ascending: true });

    if (slotErr) console.error(slotErr);

    const { data: prodData, error: prodErr } = await supabase
      .from("point_shop_products")
      .select("id, kind, name, price_points, default_capacity")
      .order("id", { ascending: true });

    if (prodErr) console.error(prodErr);

    setSlots((slotData ?? []) as SlotRow[]);
    setProducts((prodData ?? []) as ProductRow[]);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  // kind 변경 시 상단 입력값을 해당 상품 값으로 동기화
  useEffect(() => {
    const p = productByKind.get(bulkKind);
    if (!p) return;

    setBulkPricePoints(Number(p.price_points ?? 0));

    const dc = Number(p.default_capacity ?? 0);
    if (Number.isFinite(dc) && dc > 0) {
      setBulkCapacity(dc);
      return;
    }

    const caps = slots.filter((s) => s.kind === bulkKind).map((s) => s.capacity);
    if (caps.length > 0) {
      const max = Math.max(...caps);
      if (Number.isFinite(max) && max > 0) setBulkCapacity(max);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bulkKind, productByKind]);

  const toggleActive = async (id: number, is_active: boolean) => {
    await supabase.from("point_shop_time_slots").update({ is_active: !is_active }).eq("id", id);
    load();
  };

  const updateCapacity = async (id: number, capacity: number) => {
    await supabase.from("point_shop_time_slots").update({ capacity }).eq("id", id);
    load();
  };

  const bulkUpdateCapacity = async () => {
    if (!confirm(`${bulkKind}의 모든 시간대 정원을 ${bulkCapacity}로 바꿀까요?`)) return;

    const token = await getAccessToken();
    if (!token) return alert("로그인이 필요해요.");

    const res = await fetch("/api/admin/point-shop/slots/bulk-capacity", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ kind: bulkKind, capacity: bulkCapacity }),
    });

    const json = await readJson(res);
    if (!res.ok) return alert(json?.error ?? "전체 정원 수정 실패");

    await load();
    alert("전체 정원 수정 완료!");
  };

  const updateProductPrice = async () => {
    if (!confirm(`${bulkKind} 포인트 금액을 ${bulkPricePoints}P로 저장할까요?`)) return;

    const token = await getAccessToken();
    if (!token) return alert("로그인이 필요해요.");

    const res = await fetch("/api/admin/point-shop/products/update", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ kind: bulkKind, price_points: bulkPricePoints }),
    });

    const json = await readJson(res);
    if (!res.ok) return alert(json?.error ?? "포인트 금액 수정 실패");

    await load();
    alert("포인트 금액 저장 완료!");
  };

  // ✅ N일치 슬롯 생성/업데이트
  const generateSlots = async (days: number) => {
    if (!confirm(`오늘 기준 ${days}일치 시간대를 생성/업데이트 할까요? (중복은 자동 스킵)`)) return;

    const token = await getAccessToken();
    if (!token) return alert("로그인이 필요해요.");

    setGenLoading(true);
    try {
      const res = await fetch("/api/admin/point-shop/slots/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ days }),
      });

      const json = await readJson(res);
      if (!res.ok) {
        alert(json?.error ?? "시간대 생성 실패");
        return;
      }

      await load();
      alert(`생성/업데이트 완료! (추가된 슬롯: ${json?.inserted ?? 0}개)`);
    } finally {
      setGenLoading(false);
    }
  };

  if (loading) return <div className="text-sm">불러오는 중…</div>;

  return (
    <div className="space-y-6">
      <div>
        <div className="text-lg font-semibold">포인트 상점 슬롯 관리</div>
        <div className="mt-1 text-sm text-neutral-600">시간대별 정원/활성 관리 + kind 단위 일괄 수정</div>
        <div className="mt-1 text-xs text-neutral-500">
          표시는 <b>KST(Asia/Seoul)</b> 기준으로 고정돼요.
        </div>
      </div>

      {/* ✅ 상단: kind 기준 전체 수정 */}
      <div className="rounded-2xl border bg-white p-4 shadow-sm space-y-3">
        <div className="text-sm font-semibold">전체 수정</div>

        <div className="grid grid-cols-12 gap-2 items-end">
          <div className="col-span-12 md:col-span-3">
            <div className="text-xs text-neutral-600 mb-1">상품(kind)</div>
            <select
              value={bulkKind}
              onChange={(e) => setBulkKind(e.target.value as PointShopKind)}
              className="w-full rounded-md border px-3 py-2 text-sm"
            >
              {(["text_promo", "video_promo", "banner_promo"] as const).map((k) => (
                <option key={k} value={k}>
                  {KIND_LABEL[k]}
                </option>
              ))}
            </select>
          </div>

          <div className="col-span-6 md:col-span-3">
            <div className="text-xs text-neutral-600 mb-1">정원(기본/전체 적용)</div>
            <input
              type="number"
              min={1}
              value={bulkCapacity}
              onChange={(e) => setBulkCapacity(Number(e.target.value))}
              className="w-full rounded-md border px-3 py-2 text-sm"
            />
          </div>

          <div className="col-span-6 md:col-span-3">
            <div className="text-xs text-neutral-600 mb-1">포인트 금액(price_points)</div>
            <input
              type="number"
              min={0}
              value={bulkPricePoints}
              onChange={(e) => setBulkPricePoints(Number(e.target.value))}
              className="w-full rounded-md border px-3 py-2 text-sm"
            />
          </div>

          <div className="col-span-12 md:col-span-3 flex gap-2">
            <button
              onClick={bulkUpdateCapacity}
              className="flex-1 rounded-md bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-800"
            >
              전체 정원 적용
            </button>
            <button
              onClick={updateProductPrice}
              className="flex-1 rounded-md border px-3 py-2 text-sm hover:bg-neutral-50"
            >
              금액 저장
            </button>
          </div>
        </div>

        <div className="text-xs text-neutral-500">
          * “전체 정원 적용”은 해당 kind의 <b>모든 시간대(point_shop_time_slots)</b> 정원을 바꾸고,{" "}
          <b>point_shop_products.default_capacity</b>도 같이 저장(구현되어 있으면)돼요.
        </div>
      </div>

      {/* ✅ 시간대 자동 추가 */}
      <div className="rounded-2xl border bg-white p-4 shadow-sm space-y-3">
        <div className="text-sm font-semibold">시간대 자동 추가</div>

        <div className="grid grid-cols-12 gap-2 items-end">
          <div className="col-span-12 md:col-span-3">
            <div className="text-xs text-neutral-600 mb-1">오늘 기준 N일</div>
            <input
              type="number"
              min={1}
              max={60}
              value={genDays}
              onChange={(e) => setGenDays(Number(e.target.value))}
              className="w-full rounded-md border px-3 py-2 text-sm"
            />
          </div>

          <div className="col-span-12 md:col-span-9 flex gap-2">
            <button
              disabled={genLoading}
              onClick={() => generateSlots(genDays)}
              className="rounded-md bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-800 disabled:opacity-60"
            >
              {genLoading ? "생성 중…" : `${genDays}일 생성/업데이트`}
            </button>

            <button
              disabled={genLoading}
              onClick={() => generateSlots(7)}
              className="rounded-md border px-3 py-2 text-sm hover:bg-neutral-50 disabled:opacity-60"
            >
              오늘 기준 자동 업데이트(7일)
            </button>
          </div>
        </div>

        <div className="text-xs text-neutral-500">
          * 중복은 DB에서 <b>on conflict do nothing</b>으로 자동 스킵돼요.
          <br />
          * (함수 구현 기준) <b>point_shop_products.default_capacity</b>가 있으면 새 슬롯은 그 값을 따라가요.
        </div>
      </div>

      {/* ✅ 목록 */}
      <div className="rounded-2xl border bg-white shadow-sm overflow-hidden">
        <div className="grid grid-cols-12 gap-2 bg-neutral-50 px-4 py-2 text-xs">
          <div className="col-span-2">상품(kind)</div>
          <div className="col-span-5">시간(KST)</div>
          <div className="col-span-1">정원</div>
          <div className="col-span-2">상태</div>
          <div className="col-span-2">관리</div>
        </div>

        {slots.map((s) => (
          <div key={s.id} className="grid grid-cols-12 gap-2 px-4 py-3 border-t text-sm">
            <div className="col-span-2 text-xs">{s.kind}</div>

            <div className="col-span-5 text-xs">
              {fmtKstRange(s.starts_at, s.ends_at)}
              <div className="mt-1 text-[11px] text-neutral-400">
                start: {fmtKstDateTime(s.starts_at)} / end: {fmtKstDateTime(s.ends_at)}
              </div>
            </div>

            <div className="col-span-1">
              <input
                type="number"
                value={s.capacity}
                min={1}
                onChange={(e) => updateCapacity(s.id, Number(e.target.value))}
                className="w-16 rounded-md border px-2 py-1 text-xs"
              />
            </div>

            <div className="col-span-2 text-xs">{s.is_active ? "ON" : "OFF"}</div>

            <div className="col-span-2">
              <button
                onClick={() => toggleActive(s.id, s.is_active)}
                className="rounded-md border px-2 py-1 text-xs hover:bg-neutral-50"
              >
                {s.is_active ? "비활성" : "활성"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
