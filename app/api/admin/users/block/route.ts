// app/api/admin/users/block/route.ts
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireAdminRole } from "@/lib/adminGuard";

type Body = {
  user_id: string;
  mode: "block" | "unblock";
  blocked_until?: string | null; // ISO 문자열 or null(영구)
  reason?: string;
};

function pickNoticeboardId(admin: any): number | null {
  const ids = admin?.noticeboard_ids;
  if (Array.isArray(ids) && ids.length > 0) {
    const n = Number(ids[0]);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const { userId, admin } = await requireAdminRole();
    if (!admin) return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
    if (admin.role === "bronze") return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });

    const body = (await req.json()) as Body;
    const target = String(body.user_id ?? "").trim();
    if (!target) return NextResponse.json({ error: "user_id가 필요해요." }, { status: 400 });

    // ✅ AdminInfo 변경 대응: noticeboard_id -> noticeboard_ids
    // 이 액션은 게시판과 무관하지만, 로그 컬럼이 단일 noticeboard_id라서 "대표 1개"만 기록(없으면 null)
    const noticeboard_id = pickNoticeboardId(admin);

    if (body.mode === "unblock") {
      await supabaseAdmin.from("user_blocks").delete().eq("user_id", target);

      await supabaseAdmin.from("admin_audit_logs").insert({
        actor_user_id: userId,
        actor_role: admin.role,
        action: "USER_UNBLOCK",
        target_user_id: target,
        noticeboard_id,
        details: { reason: (body.reason ?? "").slice(0, 200) || null },
      });

      return NextResponse.json({ ok: true }, { status: 200 });
    }

    const reason = (body.reason ?? "").slice(0, 200);
    const blockedUntil = body.blocked_until ?? null;

    await supabaseAdmin.from("user_blocks").upsert({
      user_id: target,
      blocked_by: userId,
      blocked_until: blockedUntil,
      reason: reason || null,
    });

    await supabaseAdmin.from("admin_audit_logs").insert({
      actor_user_id: userId,
      actor_role: admin.role,
      action: "USER_BLOCK",
      target_user_id: target,
      noticeboard_id,
      details: { blocked_until: blockedUntil, reason: reason || null },
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "오류" }, { status: 500 });
  }
}
