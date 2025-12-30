// app/api/admin/community/boards/[id]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireAdminRole } from "@/lib/adminGuard";

const COMMUNITY_GROUP_KEY = "community";

// ✅ Next validator가 요구하는 시그니처:
// (request: NextRequest, context: { params: Promise<{ id: string }> })
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { userId, admin } = await requireAdminRole();
    if (!admin || admin.role !== "gold") {
      return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
    }

    // ✅ params는 Promise라서 await로 풀어야 함
    const p = await params;
    const id = Number(p.id);

    if (!Number.isFinite(id)) {
      return NextResponse.json({ error: "잘못된 요청이에요." }, { status: 400 });
    }

    // 커뮤니티 그룹만 삭제 허용(실수 방지)
    const { data: board, error: bErr } = await supabaseAdmin
      .from("noticeboard")
      .select("id,slug,name,group_key,is_active")
      .eq("id", id)
      .maybeSingle();

    if (bErr) return NextResponse.json({ error: bErr.message }, { status: 500 });
    if (!board) return NextResponse.json({ error: "대상을 찾지 못했어요." }, { status: 404 });

    if ((board as any).group_key !== COMMUNITY_GROUP_KEY) {
      return NextResponse.json({ error: "커뮤니티 게시판만 삭제할 수 있어요." }, { status: 400 });
    }

    // 소프트 삭제: is_active = false
    const { error: uErr } = await supabaseAdmin
      .from("noticeboard")
      .update({ is_active: false })
      .eq("id", id);

    if (uErr) return NextResponse.json({ error: uErr.message }, { status: 500 });

    // 운영 로그
    await supabaseAdmin.from("admin_audit_logs").insert({
      actor_user_id: userId ?? null,
      actor_role: admin.role,
      action: "COMMUNITY_NOTICEBOARD_DELETE",
      noticeboard_id: id,
      details: { slug: (board as any).slug, name: (board as any).name },
    });

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: "서버 오류" }, { status: 500 });
  }
}
