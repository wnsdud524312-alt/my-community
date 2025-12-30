// app/api/inquiries/mine/route.ts
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { getSessionUserOrThrow } from "@/lib/supabaseRouteClient";

export async function GET() {
  try {
    const { user } = await getSessionUserOrThrow();

    // 문의 목록
    const { data: inquiries, error: qErr } = await supabaseAdmin
      .from("inquiries")
      .select("id,user_id,title,status,created_at,updated_at,answered_at,answered_by")
      .eq("user_id", user.id)
      .order("id", { ascending: false })
      .limit(50);

    if (qErr) return NextResponse.json({ error: qErr.message }, { status: 400 });

    const ids = (inquiries ?? []).map((x: any) => x.id).filter(Boolean);
    let messages: any[] = [];

    if (ids.length) {
      const { data: msgs, error: mErr } = await supabaseAdmin
        .from("inquiry_messages")
        .select("id,inquiry_id,actor_user_id,actor_role,body,image_urls,created_at")
        .in("inquiry_id", ids)
        .order("id", { ascending: true });

      if (mErr) return NextResponse.json({ error: mErr.message }, { status: 400 });
      messages = msgs ?? [];
    }

    return NextResponse.json({ ok: true, inquiries: inquiries ?? [], messages }, { status: 200 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "내 문의 조회 실패" }, { status: 500 });
  }
}
