// app/points/shop/my/page.tsx
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

type AppRow = {
  id: number;
  product_id: number;
  slot_id: number;
  status: "pending" | "approved" | "rejected" | "canceled";
  payload: any;
  points_amount: number;
  created_at: string;
};

type SlotMini = { id: number; starts_at: string; ends_at: string; capacity: number };
type ProductMini = { id: number; kind: string; name: string; price_points: number };

function statusLabel(s: AppRow["status"]) {
  switch (s) {
    case "pending":
      return "검토중";
    case "approved":
      return "승인됨";
    case "rejected":
      return "거절됨";
    case "canceled":
      return "취소됨";
    default:
      return s;
  }
}

export default function MyPointShopAppsPage() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<AppRow[]>([]);
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const [productsMap, setProductsMap] = useState<Record<number, ProductMini>>({});
  const [slotsMap, setSlotsMap] = useState<Record<number, SlotMini>>({});

  const load = async () => {
    setLoading(true);
    setToast(null);

    const { data, error } = await supabase
      .from("point_shop_applications")
      .select("id,product_id,slot_id,status,payload,points_amount,created_at")
      .order("id", { ascending: false });

    if (error) {
      console.error("point_shop_applications fetch error:", error);
      setRows([]);
      setLoading(false);
      setToast({ type: "err", msg: "신청 내역을 불러오지 못했어요." });
      return;
    }

    const list = (data ?? []) as AppRow[];
    setRows(list);

    // 제품/슬롯 추가 정보 로딩(간단 맵)
    const pids = Array.from(new Set(list.map((r) => r.product_id)));
    const sids = Array.from(new Set(list.map((r) => r.slot_id)));

    if (pids.length > 0) {
      const { data: ps } = await supabase
        .from("point_shop_products")
        .select("id,kind,name,price_points")
        .in("id", pids);

      const m: Record<number, ProductMini> = {};
      (ps ?? []).forEach((p: any) => (m[p.id] = p));
      setProductsMap(m);
    } else {
      setProductsMap({});
    }

    if (sids.length > 0) {
      const { data: ss } = await supabase
        .from("point_shop_time_slots")
        .select("id,starts_at,ends_at,capacity")
        .in("id", sids);

      const m: Record<number, SlotMini> = {};
      (ss ?? []).forEach((s: any) => (m[s.id] = s));
      setSlotsMap(m);
    } else {
      setSlotsMap({});
    }

    setLoading(false);
  };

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

  useEffect(() => {
    if (!checkingAuth && isLoggedIn) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkingAuth, isLoggedIn]);

  const onCancel = async (id: number) => {
    setToast(null);

    const { error } = await supabase.rpc("rpc_point_shop_cancel", { p_app_id: id });
    if (error) {
      console.error("rpc_point_shop_cancel error:", error);
      setToast({ type: "err", msg: (error as any)?.message ?? "취소에 실패했어요." });
      return;
    }

    setToast({ type: "ok", msg: "취소 및 환불이 처리됐어요." });
    load();
  };

  if (!checkingAuth && !isLoggedIn) {
    return (
      <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
        <div className="text-lg font-semibold">내 신청</div>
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
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="text-lg font-semibold">내 신청</div>
          <div className="mt-1 text-sm text-neutral-600">검토중/승인/거절/취소 상태를 확인할 수 있어요.</div>
        </div>
        <Link href="/points/shop" className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50">
          상점으로
        </Link>
      </div>

      {toast && (
        <div
          className={`rounded-xl border p-3 text-sm ${
            toast.type === "ok" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {toast.msg}
        </div>
      )}

      <div className="rounded-2xl border border-neutral-200 bg-white shadow-sm overflow-hidden">
        <div className="grid grid-cols-12 gap-2 border-b border-neutral-100 bg-neutral-50 px-4 py-3 text-xs text-neutral-600">
          <div className="col-span-4">상품</div>
          <div className="col-span-3">시간</div>
          <div className="col-span-2">상태</div>
          <div className="col-span-1">금액</div>
          <div className="col-span-2">액션</div>
        </div>

        {loading ? (
          <div className="p-5 text-sm text-neutral-600">불러오는 중…</div>
        ) : rows.length === 0 ? (
          <div className="p-5 text-sm text-neutral-600">신청 내역이 없어요.</div>
        ) : (
          <div className="divide-y divide-neutral-100">
            {rows.map((r) => {
              const p = productsMap[r.product_id];
              const s = slotsMap[r.slot_id];

              const nowMs = Date.now();

              // 슬롯 시작/종료 시각 파싱 (없으면 null)
              const startMs = s?.starts_at ? new Date(s.starts_at).getTime() : null;
              const endMs = s?.ends_at ? new Date(s.ends_at).getTime() : null;

              // ✅ 시작 전이면 true (시간을 모르면 false로 둬서 버튼 숨김)
              const notStarted = startMs !== null ? nowMs < startMs : false;

              // 기존 상태 조건 + 시작 전 조건
              const canCancel = (r.status === "pending" || r.status === "approved") && notStarted;

              const timeText =
                s?.starts_at && s?.ends_at
                  ? `${new Date(s.starts_at).toLocaleString("ko-KR")} ~ ${new Date(s.ends_at).toLocaleTimeString("ko-KR", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}`
                  : `#${r.slot_id}`;

              // 액션 칸에 보여줄 보조 문구
              let actionHint: string | null = null;
              if (r.status === "pending" || r.status === "approved") {
                if (startMs === null) actionHint = "시간 확인 불가";
                else if (nowMs >= startMs) actionHint = "시작된 시간대";
              }
              if (endMs !== null && nowMs >= endMs) actionHint = "종료된 시간대";

              return (
                <div key={r.id} className="grid grid-cols-12 gap-2 px-4 py-3 text-sm">
                  <div className="col-span-4">
                    <div className="text-xs font-semibold text-neutral-900">{p?.name ?? `상품 #${r.product_id}`}</div>
                    <div className="mt-1 text-[11px] text-neutral-500">{p?.kind ?? ""}</div>
                  </div>

                  <div className="col-span-3 text-xs text-neutral-700">{timeText}</div>
                  <div className="col-span-2 text-xs text-neutral-700">{statusLabel(r.status)}</div>
                  <div className="col-span-1 text-xs font-semibold text-neutral-900">{r.points_amount}P</div>

                  <div className="col-span-2">
                    {canCancel ? (
                      <button
                        type="button"
                        onClick={() => onCancel(r.id)}
                        className="rounded-md border border-neutral-200 bg-white px-2 py-1 text-xs hover:bg-neutral-50"
                      >
                        취소(환불)
                      </button>
                    ) : actionHint ? (
                      <span className="text-xs text-neutral-400">{actionHint}</span>
                    ) : (
                      <span className="text-xs text-neutral-400">-</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
