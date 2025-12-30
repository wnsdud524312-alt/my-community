// app/api/auth/delete-account/route.ts
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { getSessionUserOrThrow } from "@/lib/supabaseRouteClient";

export async function POST(req: Request) {
  try {
    const { user } = await getSessionUserOrThrow();

    const body = await req.json().catch(() => ({}));
    if (!body?.confirm) {
      return NextResponse.json({ error: "confirm 값이 필요해요." }, { status: 400 });
    }

    const uid = user.id;

    // =========================
    // ✅ 1) FK 걸릴 수 있는 것부터 정리
    // (덤프 스키마 기준 존재 테이블만 사용)
    // =========================

    // notifications: user_id / actor_id
    await supabaseAdmin.from("notifications").delete().eq("user_id", uid);
    await supabaseAdmin.from("notifications").delete().eq("actor_id", uid);

    // point_transactions: user_id / from_user_id (ref_* FK 가능성 때문에 먼저 삭제)
    await supabaseAdmin.from("point_transactions").delete().eq("user_id", uid);
    await supabaseAdmin.from("point_transactions").delete().eq("from_user_id", uid);

    // point_shop_applications
    await supabaseAdmin.from("point_shop_applications").delete().eq("user_id", uid);

    // post_likes
    await supabaseAdmin.from("post_likes").delete().eq("user_id", uid);

    // post_comments
    await supabaseAdmin.from("post_comments").delete().eq("author_id", uid);

    // posts: 덤프에 author_id, user_id 둘 다 존재
    await supabaseAdmin.from("posts").delete().eq("author_id", uid);
    await supabaseAdmin.from("posts").delete().eq("user_id", uid);

    // event_posts
    await supabaseAdmin.from("event_posts").delete().eq("author_id", uid);

    // inquiries
    await supabaseAdmin.from("inquiries").delete().eq("user_id", uid);

    // point_events
    await supabaseAdmin.from("point_events").delete().eq("user_id", uid);

    // user_points
    await supabaseAdmin.from("user_points").delete().eq("user_id", uid);

    // user_blocks: user_id / blocked_by
    await supabaseAdmin.from("user_blocks").delete().eq("user_id", uid);
    await supabaseAdmin.from("user_blocks").delete().eq("blocked_by", uid);

    // admin_roles / admin_bronze_noticeboards (혹시 운영자였던 경우)
    await supabaseAdmin.from("admin_roles").delete().eq("user_id", uid);
    await supabaseAdmin.from("admin_bronze_noticeboards").delete().eq("user_id", uid);

    // profiles
    await supabaseAdmin.from("profiles").delete().eq("id", uid);

    // =========================
    // ✅ 2) Auth 유저 삭제 (Service Role)
    // =========================
    const { error: delErr } = await supabaseAdmin.auth.admin.deleteUser(uid);
    if (delErr) {
      return NextResponse.json({ error: delErr.message ?? "Auth 유저 삭제 실패" }, { status: 500 });
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "오류" }, { status: 500 });
  }
}
