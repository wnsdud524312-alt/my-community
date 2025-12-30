// app/api/admin/point-shop/applications/[id]/approve/route.ts
import { NextRequest, NextResponse } from "next/server";
import { requireAdminRole } from "@/lib/adminGuard";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

function parseIdFallback(req: NextRequest) {
  // /api/admin/point-shop/applications/[id]/approve
  const url = new URL(req.url);
  const parts = url.pathname.split("/").filter(Boolean);
  const i = parts.indexOf("applications");
  if (i < 0) return NaN;
  return Number(parts[i + 1]);
}

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const { admin, userId } = await requireAdminRole();

    if (!admin || admin.role === "bronze") {
      return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
    }

    // ✅ Next 16: params가 Promise로 들어올 수 있어 await 처리
    const { id } = await ctx.params;

    const appId = Number(id ?? NaN);
    const finalId = Number.isFinite(appId) ? appId : parseIdFallback(req);

    if (!Number.isFinite(finalId)) {
      return NextResponse.json({ error: "잘못된 신청 ID예요." }, { status: 400 });
    }

    const { data: app, error: appErr } = await supabaseAdmin
      .from("point_shop_applications")
      .select("id,user_id,status")
      .eq("id", finalId)
      .maybeSingle();

    if (appErr) return NextResponse.json({ error: appErr.message }, { status: 500 });
    if (!app) return NextResponse.json({ error: "신청을 찾을 수 없어요." }, { status: 404 });

    if ((app as any).status !== "pending") {
      return NextResponse.json(
        { error: "검토중(pending) 상태만 승인할 수 있어요." },
        { status: 400 }
      );
    }

    const { error: updErr } = await supabaseAdmin
      .from("point_shop_applications")
      .update({ status: "approved" })
      .eq("id", finalId);

    if (updErr) return NextResponse.json({ error: updErr.message }, { status: 500 });

    const { error: notiErr } = await supabaseAdmin.from("notifications").insert({
      user_id: (app as any).user_id,
      actor_id: userId,
      type: "point_shop_approved",
      board_slug: "point-shop",
      post_id: null,
      comment_id: null,
      is_read: false,
    });

    if (notiErr) {
      return NextResponse.json(
        { error: `알림 생성 실패: ${notiErr.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    console.error(e);
    return NextResponse.json({ error: e?.message ?? "서버 오류" }, { status: 500 });
  }
}
