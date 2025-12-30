// app/api/admin/users/block/route.ts
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireAdminRole } from "@/lib/adminGuard";

type Body = {
  user_id: string;
  mode: "block" | "unblock";
  blocked_until?: string | null; // ISO 문자열 or null(영구)
  reason?: string;
};

export async function POST(req: Request) {
  try {
    const { userId, admin } = await requireAdminRole();
    if (!admin) return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
    if (admin.role === "bronze") return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });

    const body = (await req.json()) as Body;
    const target = String(body.user_id ?? "").trim();
    if (!target) return NextResponse.json({ error: "user_id가 필요해요." }, { status: 400 });

    if (body.mode === "unblock") {
      await supabaseAdmin.from("user_blocks").delete().eq("user_id", target);

      await supabaseAdmin.from("admin_audit_logs").insert({
        actor_user_id: userId,
        actor_role: admin.role,
        action: "USER_UNBLOCK",
        target_user_id: target,
        noticeboard_id: admin.noticeboard_id,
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
      noticeboard_id: admin.noticeboard_id,
      details: { blocked_until: blockedUntil, reason: reason || null },
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "오류" }, { status: 500 });
  }
}
