import { NextResponse } from "next/server";
import { requireAdminRole } from "@/lib/adminGuard";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export async function POST(req: Request) {
  try {
    const { admin } = await requireAdminRole();
    if (!admin || admin.role === "bronze") {
      return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const days = Number(body?.days ?? 7);

    if (!Number.isFinite(days) || days <= 0 || days > 60) {
      return NextResponse.json({ error: "days는 1~60 사이로 입력해 주세요." }, { status: 400 });
    }

    const { data, error } = await supabaseAdmin.rpc("generate_point_shop_time_slots", { p_days: days });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ ok: true, inserted: data ?? 0 });
  } catch (e: any) {
    console.error(e);
    return NextResponse.json({ error: e?.message ?? "서버 오류" }, { status: 500 });
  }
}
