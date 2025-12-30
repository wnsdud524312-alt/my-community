// app/api/admin/point-shop/applications/route.ts
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireAdminRole } from "@/lib/adminGuard";

type Status = "pending" | "approved" | "rejected" | "canceled";

export async function GET(req: Request) {
  try {
    const { admin } = await requireAdminRole();
    if (!admin) return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });

    // 이 페이지는 덤프상 /admin 진입 자체가 canEvents(=골드)에서만 링크가 열리지만,
    // 혹시 직접 URL 접근하는 경우도 막아두는 편이 안전합니다.
    if (admin.role === "bronze") return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });

    const url = new URL(req.url);
    const status = String(url.searchParams.get("status") ?? "all");

    let q = supabaseAdmin
      .from("point_shop_applications")
      .select("id,user_id,product_id,slot_id,status,payload,points_amount,created_at")
      .order("id", { ascending: false });

    if (status !== "all") {
      // Status 값 외 들어오면 그냥 all로 취급(에러 방지)
      const allowed: Status[] = ["pending", "approved", "rejected", "canceled"];
      if (allowed.includes(status as Status)) q = q.eq("status", status as Status);
    }

    const { data, error } = await q;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ apps: data ?? [] }, { status: 200 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "조회 실패" }, { status: 500 });
  }
}
