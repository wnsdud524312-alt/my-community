// app/api/admin/point-shop/products/update/route.ts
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
    const price_points = Number(body?.price_points);

    if (!kind) return NextResponse.json({ error: "kind가 필요해요." }, { status: 400 });
    if (!Number.isFinite(price_points) || price_points < 0) {
      return NextResponse.json({ error: "price_points가 올바르지 않아요." }, { status: 400 });
    }

    const { error } = await supabaseAdmin
      .from("point_shop_products")
      .update({ price_points })
      .eq("kind", kind);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    console.error(e);
    return NextResponse.json({ error: e?.message ?? "서버 오류" }, { status: 500 });
  }
}
