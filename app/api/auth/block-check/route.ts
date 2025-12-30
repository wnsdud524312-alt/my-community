// app/api/auth/block-check/route.ts
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { getSessionUserOrThrow } from "@/lib/supabaseRouteClient";

export async function GET() {
  try {
    const { user } = await getSessionUserOrThrow();

    const { data, error } = await supabaseAdmin
      .from("user_blocks")
      .select("blocked_until, reason")
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: "차단 조회 실패" }, { status: 500 });
    }

    if (!data) {
      return NextResponse.json({ blocked: false }, { status: 200 });
    }

    // blocked_until이 null이면 영구 차단
    if (data.blocked_until === null) {
      return NextResponse.json(
        { blocked: true, blocked_until: null, reason: data.reason ?? null },
        { status: 200 }
      );
    }

    // blocked_until이 미래면 차단 유지, 과거면 만료(하지만 row가 남아있을 수 있음)
    const untilMs = Date.parse(data.blocked_until);
    const nowMs = Date.now();
    const isActive = Number.isFinite(untilMs) ? untilMs > nowMs : true;

    return NextResponse.json(
      { blocked: isActive, blocked_until: data.blocked_until, reason: data.reason ?? null },
      { status: 200 }
    );
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "오류" }, { status: 401 });
  }
}
