// app/api/admin/users/title/route.ts
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireAdminRole } from "@/lib/adminGuard";

type Body = {
  target_user_id: string;
  title_prefix: string | null; // null or "" => 회수
  reason?: string;
};

export async function POST(req: Request) {
  try {
    const { userId, admin } = await requireAdminRole();
    if (!admin) return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });

    // ✅ 요구사항: 골드만 칭호 지급/회수/교체 가능
    if (admin.role !== "gold") {
      return NextResponse.json({ error: "gold만 칭호를 변경할 수 있어요." }, { status: 403 });
    }

    const body = (await req.json()) as Body;
    const target = (body?.target_user_id ?? "").trim();
    const reason = (body?.reason ? String(body.reason) : "").slice(0, 200);

    if (!target) {
      return NextResponse.json({ error: "target_user_id가 필요해요" }, { status: 400 });
    }

    let title = body?.title_prefix;
    if (typeof title === "string") {
      title = title.trim();
      if (title.length === 0) title = null;
      // 너무 긴 문자열 방지(이모지 몇 개 정도만)
      if (title && title.length > 16) {
        return NextResponse.json({ error: "칭호가 너무 길어요(최대 16자)." }, { status: 400 });
      }
    } else {
      title = null;
    }

    const { error: uErr } = await supabaseAdmin
      .from("profiles")
      .update({ title_prefix: title })
      .eq("id", target);

    if (uErr) return NextResponse.json({ error: uErr.message }, { status: 500 });

    await supabaseAdmin.from("admin_audit_logs").insert({
      actor_user_id: userId,
      actor_role: admin.role,
      action: "USER_TITLE_SET",
      target_user_id: target,
      noticeboard_id: null,
      details: { title_prefix: title, reason: reason || null },
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "오류" }, { status: 500 });
  }
}
