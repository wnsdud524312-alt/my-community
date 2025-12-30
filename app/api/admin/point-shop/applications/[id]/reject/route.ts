// app/api/admin/point-shop/applications/[id]/reject/route.ts
import { NextRequest, NextResponse } from "next/server";
import { requireAdminRole } from "@/lib/adminGuard";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

function parseIdFallback(req: NextRequest) {
  // /api/admin/point-shop/applications/[id]/reject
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

    const body = await req.json().catch(() => ({}));
    const reason = typeof (body as any)?.reason === "string" ? (body as any).reason : "";

    // ✅ Next 16: params는 Promise일 수 있어 await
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
        { error: "검토중(pending) 상태만 거절할 수 있어요." },
        { status: 400 }
      );
    }

    const { error: updErr } = await supabaseAdmin
      .from("point_shop_applications")
      .update({ status: "rejected", reject_reason: reason || null })
      .eq("id", finalId);

    if (updErr) return NextResponse.json({ error: updErr.message }, { status: 500 });

    const { error: notiErr } = await supabaseAdmin.from("notifications").insert({
      user_id: (app as any).user_id,
      actor_id: userId,
      type: "point_shop_rejected",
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
