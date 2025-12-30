// app/admin/point-shop/page.tsx
"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

type Status = "pending" | "approved" | "rejected" | "canceled";

type AppRow = {
  id: number;
  user_id: string;
  product_id: number;
  slot_id: number;
  status: Status;
  payload: any;
  points_amount: number;
  created_at: string;
};

type ProductRow = {
  id: number;
  kind: string;
  name: string;
  price_points: number;
};

type SlotRow = {
  id: number;
  product_id: number;
  starts_at: string;
  ends_at: string;
  capacity: number;
};

const STATUS_LABEL: Record<Status, string> = {
  pending: "검토중",
  approved: "승인됨",
  rejected: "거절됨",
  canceled: "취소됨",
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

function extractYouTubeId(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtu.be")) return u.pathname.replace("/", "") || null;

    if (u.hostname.includes("youtube.com")) {
      const v = u.searchParams.get("v");
      if (v) return v;

      const parts = u.pathname.split("/").filter(Boolean);

      const embedIdx = parts.indexOf("embed");
      if (embedIdx >= 0 && parts[embedIdx + 1]) return parts[embedIdx + 1];

      const shortsIdx = parts.indexOf("shorts");
      if (shortsIdx >= 0 && parts[shortsIdx + 1]) return parts[shortsIdx + 1];
    }
    return null;
  } catch {
    return null;
  }
}

function toYoutubeEmbed(url: string) {
  const id = extractYouTubeId(url);
  return id ? `https://www.youtube.com/embed/${id}` : url;
}

function tryParseJson(v: any) {
  if (!v) return v;
  if (typeof v === "object") return v;
  if (typeof v === "string") {
    const s = v.trim();
    if (!s) return v;
    if (s.startsWith("{") || s.startsWith("[")) {
      try {
        return JSON.parse(s);
      } catch {
        return v;
      }
    }
  }
  return v;
}

function collectStringUrls(v: any, out: string[]) {
  if (!v) return;
  if (typeof v === "string") {
    const s = v.trim();
    if (s.startsWith("http://") || s.startsWith("https://")) out.push(s);
    return;
  }
  if (Array.isArray(v)) {
    v.forEach((x) => collectStringUrls(x, out));
    return;
  }
  if (typeof v === "object") {
    Object.values(v).forEach((x) => collectStringUrls(x, out));
  }
}

export default function AdminPointShopPage() {
  const [loading, setLoading] = useState(true);
  const [apps, setApps] = useState<AppRow[]>([]);
  const [products, setProducts] = useState<Record<number, ProductRow>>({});
  const [slots, setSlots] = useState<Record<number, SlotRow>>({});
  const [filter, setFilter] = useState<Status | "all">("pending");

  const [selected, setSelected] = useState<AppRow | null>(null);
  const [rejectNote, setRejectNote] = useState("");

  const payloadObj = useMemo(() => (selected ? tryParseJson(selected.payload) : null), [selected]);

  const payloadLinks = useMemo(() => {
    if (!payloadObj)
      return {
        youtube: [] as Array<{ url: string; id: string; embed: string }>,
        urls: [] as string[],
      };

    const list: string[] = [];
    collectStringUrls(payloadObj, list);

    const uniq = Array.from(new Set(list));
    const youtube: Array<{ url: string; id: string; embed: string }> = [];
    const urls: string[] = [];

    for (const u of uniq) {
      const id = extractYouTubeId(u);
      if (id) youtube.push({ url: u, id, embed: toYoutubeEmbed(u) });
      else urls.push(u);
    }

    return { youtube, urls };
  }, [payloadObj]);

  /**
   * ✅ 중요: 운영자 페이지에서 다른 유저 신청까지 보이려면
   * point_shop_applications는 RLS 때문에 클라이언트 조회가 막힐 수 있어요.
   * 그래서 목록은 서버 API(서비스 롤)로 가져오도록 변경했습니다.
   *
   * 필요 API:
   *  - GET /api/admin/point-shop/applications?status=all|pending|approved|rejected|canceled
   */
  const load = async () => {
    setLoading(true);

    try {
      const token = await getAccessToken();
      if (!token) {
        alert("로그인이 필요해요.");
        setApps([]);
        setProducts({});
        setSlots({});
        setLoading(false);
        return;
      }

      const status = filter === "all" ? "all" : filter;

      const res = await fetch(
        `/api/admin/point-shop/applications?status=${encodeURIComponent(status)}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
          },
          cache: "no-store",
        }
      );

      const json = await readJson(res);
      if (!res.ok) {
        console.error("applications fetch error:", json);
        setApps([]);
        setProducts({});
        setSlots({});
        setLoading(false);
        return;
      }

      const list = (json.apps ?? []) as AppRow[];
      setApps(list);

      const pids = Array.from(new Set(list.map((r) => r.product_id)));
      const sids = Array.from(new Set(list.map((r) => r.slot_id)));

      if (pids.length > 0) {
        const { data: ps } = await supabase
          .from("point_shop_products")
          .select("id,kind,name,price_points")
          .in("id", pids);

        const m: Record<number, ProductRow> = {};
        (ps ?? []).forEach((p: any) => (m[p.id] = p));
        setProducts(m);
      } else {
        setProducts({});
      }

      if (sids.length > 0) {
        const { data: ss } = await supabase
          .from("point_shop_time_slots")
          .select("id,product_id,starts_at,ends_at,capacity")
          .in("id", sids);

        const m: Record<number, SlotRow> = {};
        (ss ?? []).forEach((s: any) => (m[s.id] = s));
        setSlots(m);
      } else {
        setSlots({});
      }
    } catch (e) {
      console.error(e);
      setApps([]);
      setProducts({});
      setSlots({});
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  const approve = async (id: number) => {
    if (!confirm("이 신청을 승인할까요?")) return;

    try {
      const token = await getAccessToken();
      if (!token) {
        alert("로그인이 필요해요.");
        return;
      }

      const res = await fetch(`/api/admin/point-shop/applications/${id}/approve`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const json = await readJson(res);
      if (!res.ok) {
        alert(json?.error ?? "승인 실패");
        return;
      }

      await load();
      setSelected(null);
    } catch (e) {
      console.error(e);
      alert("승인 실패");
    }
  };

  const reject = async (id: number) => {
    try {
      const token = await getAccessToken();
      if (!token) {
        alert("로그인이 필요해요.");
        return;
      }

      const res = await fetch(`/api/admin/point-shop/applications/${id}/reject`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ reason: rejectNote }),
      });

      const json = await readJson(res);
      if (!res.ok) {
        alert(json?.error ?? "거절 실패");
        return;
      }

      setRejectNote("");
      await load();
      setSelected(null);
    } catch (e) {
      console.error(e);
      alert("거절 실패");
    }
  };

  const filteredCount = useMemo(() => apps.length, [apps]);

  return (
    <div className="space-y-6">
      {/* ✅ 헤더 + 우측 버튼 */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-lg font-semibold">포인트 상점 관리</div>
          <div className="mt-1 text-sm text-neutral-600">홍보 신청 검토 및 슬롯 관리</div>
        </div>

        {/* ✅ 추가: 슬롯 페이지 이동 버튼 */}
        <Link
          href="/admin/point-shop/slots"
          className="shrink-0 rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
        >
          슬롯 관리
        </Link>
      </div>

      {/* 필터 */}
      <div className="flex items-center gap-2">
        {(["all", "pending", "approved", "rejected", "canceled"] as const).map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`rounded-md border px-3 py-1 text-sm ${
              filter === s ? "bg-neutral-900 text-white" : "bg-white"
            }`}
          >
            {s === "all" ? "전체" : STATUS_LABEL[s]}
          </button>
        ))}
        <div className="ml-2 text-xs text-neutral-500">총 {filteredCount}건</div>
      </div>

      {/* 목록 */}
      <div className="rounded-2xl border bg-white shadow-sm overflow-hidden">
        <div className="grid grid-cols-12 gap-2 bg-neutral-50 px-4 py-2 text-xs">
          <div className="col-span-3">상품</div>
          <div className="col-span-3">시간</div>
          <div className="col-span-2">상태</div>
          <div className="col-span-2">포인트</div>
          <div className="col-span-2">관리</div>
        </div>

        {loading ? (
          <div className="p-4 text-sm">불러오는 중…</div>
        ) : apps.length === 0 ? (
          <div className="p-4 text-sm">신청이 없어요.</div>
        ) : (
          apps.map((a) => {
            const p = products[a.product_id];
            const s = slots[a.slot_id];
            return (
              <div key={a.id} className="grid grid-cols-12 gap-2 px-4 py-3 border-t text-sm">
                <div className="col-span-3">
                  <div className="font-semibold">{p?.name ?? "-"}</div>
                  <div className="text-xs text-neutral-500">{p?.kind ?? "-"}</div>
                </div>
                <div className="col-span-3 text-xs">
                  {s
                    ? `${new Date(s.starts_at).toLocaleString("ko-KR")} ~ ${new Date(
                        s.ends_at
                      ).toLocaleTimeString("ko-KR")}`
                    : "-"}
                </div>
                <div className="col-span-2 text-xs">{STATUS_LABEL[a.status]}</div>
                <div className="col-span-2 text-xs font-semibold">{a.points_amount}P</div>
                <div className="col-span-2">
                  <button
                    onClick={() => {
                      setSelected(a);
                      setRejectNote("");
                    }}
                    className="rounded-md border px-2 py-1 text-xs hover:bg-neutral-50"
                  >
                    상세
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* 상세 모달 */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-2xl bg-white shadow-xl p-5 space-y-4">
            <div className="text-sm font-semibold">신청 상세</div>

            <div className="space-y-3">
              {/* ✅ 유튜브/링크 빠른 검토 */}
              {payloadLinks.youtube.length > 0 && (
                <div className="space-y-3">
                  <div className="text-xs font-medium text-neutral-700">유튜브</div>

                  {payloadLinks.youtube.map((y) => (
                    <div key={y.id} className="rounded-xl border bg-white p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs text-neutral-600 break-all">{y.url}</div>
                        <a
                          href={y.url}
                          target="_blank"
                          rel="noreferrer"
                          className="shrink-0 rounded-md border px-2 py-1 text-xs hover:bg-neutral-50"
                        >
                          링크 열기
                        </a>
                      </div>

                      <div className="aspect-video w-full overflow-hidden rounded-lg border bg-black">
                        <iframe
                          src={y.embed}
                          title={`youtube-${y.id}`}
                          className="h-full w-full"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {payloadLinks.urls.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-medium text-neutral-700">링크</div>
                  <div className="flex flex-wrap gap-2">
                    {payloadLinks.urls.slice(0, 6).map((u) => (
                      <a
                        key={u}
                        href={u}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-md border bg-white px-2 py-1 text-xs hover:bg-neutral-50 break-all"
                      >
                        {u}
                      </a>
                    ))}
                  </div>
                  {payloadLinks.urls.length > 6 && (
                    <div className="text-[11px] text-neutral-500">
                      링크 {payloadLinks.urls.length}개 중 6개만 표시
                    </div>
                  )}
                </div>
              )}

              <pre className="rounded-md bg-neutral-50 p-3 text-xs overflow-auto max-h-[240px]">
{JSON.stringify(payloadObj ?? selected.payload, null, 2)}
              </pre>
            </div>

            {selected.status === "pending" && (
              <>
                <textarea
                  value={rejectNote}
                  onChange={(e) => setRejectNote(e.target.value)}
                  placeholder="거절 사유 (선택)"
                  className="w-full rounded-md border px-3 py-2 text-sm"
                />
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => approve(selected.id)}
                    className="rounded-md bg-emerald-600 px-3 py-2 text-sm text-white"
                  >
                    승인
                  </button>
                  <button
                    onClick={() => reject(selected.id)}
                    className="rounded-md bg-red-600 px-3 py-2 text-sm text-white"
                  >
                    거절
                  </button>
                </div>
              </>
            )}

            <div className="flex justify-end">
              <button
                onClick={() => setSelected(null)}
                className="rounded-md border px-3 py-2 text-sm"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
