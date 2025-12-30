// app/api/admin/point-shop/slots/bulk-capacity/route.ts
import { NextResponse } from "next/server";
import { requireAdminRole } from "@/lib/adminGuard";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

type PointShopKind = "text_promo" | "video_promo" | "banner_promo";

export async function POST(req: Request) {
  try {
    const { admin } = await requireAdminRole();
    if (!admin || admin.role === "bronze") {
      return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const kind = body?.kind as PointShopKind | undefined;
    const capacity = Number(body?.capacity);

    if (!kind) return NextResponse.json({ error: "kind가 필요해요." }, { status: 400 });
    if (!Number.isFinite(capacity) || capacity <= 0) {
      return NextResponse.json({ error: "capacity가 올바르지 않아요." }, { status: 400 });
    }

    // 1) 해당 kind 슬롯 전체 capacity 변경
    const { error: upSlotsErr } = await supabaseAdmin
      .from("point_shop_time_slots")
      .update({ capacity })
      .eq("kind", kind);

    if (upSlotsErr) {
      return NextResponse.json({ error: upSlotsErr.message }, { status: 500 });
    }

    // 2) (default_capacity 컬럼이 있으면) 기본 정원도 함께 저장
    // 컬럼이 아직 없으면 여기서 에러날 수 있으니, 위 SQL 먼저 적용 권장
    const { error: upProdErr } = await supabaseAdmin
      .from("point_shop_products")
      .update({ default_capacity: capacity } as any)
      .eq("kind", kind);

    // default_capacity 컬럼이 없을 수도 있어서, 슬롯 업데이트는 성공으로 보고 경고만 남김
    if (upProdErr) console.warn("default_capacity update warn:", upProdErr);

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    console.error(e);
    return NextResponse.json({ error: e?.message ?? "서버 오류" }, { status: 500 });
  }
}
