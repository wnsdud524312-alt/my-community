// app/api/public/video-promos/route.ts
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

type Row = {
  id: number;
  created_at: string;
  payload: any;
  point_shop_time_slots: { starts_at: string; ends_at: string } | null;
  point_shop_products: { kind: string } | null;
};

export async function GET() {
  try {
    const nowIso = new Date().toISOString();

    // ✅ approved + video_promo + "지금 시간대"에 해당하는 슬롯만
    // ✅ PostgREST에서 필터가 제대로 먹도록 !inner 조인 강제
    const { data, error } = await supabaseAdmin
      .from("point_shop_applications")
      .select(
        `
        id,
        created_at,
        payload,
        point_shop_time_slots:slot_id!inner(starts_at, ends_at),
        point_shop_products:product_id!inner(kind)
      `
      )
      .eq("status", "approved")
      .eq("point_shop_products.kind", "video_promo")
      .lte("point_shop_time_slots.starts_at", nowIso)
      .gt("point_shop_time_slots.ends_at", nowIso)
      .order("created_at", { ascending: false });

    if (error) throw error;

    const rows = (data ?? []) as unknown as Row[];

    const items = rows
      .map((r) => {
        const videoUrl = (r.payload as any)?.video_url ?? "";
        const relation = (r.payload as any)?.relation ?? "";
        return {
          id: r.id,
          created_at: r.created_at,
          video_url: videoUrl,
          relation,
        };
      })
      .filter((x) => typeof x.video_url === "string" && x.video_url.length > 0);

    return NextResponse.json({ items }, { status: 200 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "failed" }, { status: 500 });
  }
}
