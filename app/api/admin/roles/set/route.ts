// app/api/admin/roles/set/route.ts
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireAdminRole } from "@/lib/adminGuard";

type Body = {
  target_user_id: string;
  role: "gold" | "silver" | "bronze" | "none";

  // ✅ 신규(복수 게시판)
  noticeboard_ids?: number[] | null;

  // ✅ 구버전 호환(단일 게시판)
  noticeboard_id?: number | null;

  reason?: string;
};

function uniqBoardIds(input: unknown): number[] {
  const arr = Array.isArray(input) ? input : [];
  const set = new Set<number>();
  for (const v of arr) {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) set.add(n);
  }
  return Array.from(set);
}

export async function POST(req: Request) {
  try {
    const { userId, admin } = await requireAdminRole();

    // ✅ gold만 허용
    if (!admin || admin.role !== "gold") {
      return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
    }

    const body = (await req.json()) as Body;

    const target = String(body?.target_user_id ?? "").trim();
    const role = body?.role;
    const reason = (body?.reason ?? "").slice(0, 200);

    if (!target) return NextResponse.json({ error: "target_user_id가 필요해요" }, { status: 400 });
    if (!role) return NextResponse.json({ error: "role이 필요해요" }, { status: 400 });

    // ✅ bronze 게시판 ids 구성 (신규 + 구버전 호환)
    let nbIds: number[] = [];
    if (role === "bronze") {
      const fromNew = uniqBoardIds(body?.noticeboard_ids);
      const fromOld =
        body?.noticeboard_id === null || body?.noticeboard_id === undefined
          ? []
          : uniqBoardIds([body.noticeboard_id]);

      nbIds = uniqBoardIds([...fromNew, ...fromOld]);

      if (nbIds.length === 0) {
        return NextResponse.json(
          { error: "브론즈는 noticeboard_ids에 최소 1개(1 이상 숫자)가 필요해요." },
          { status: 400 }
        );
      }
    }

    // ✅ 하위호환: 단일 컬럼은 첫 번째로 유지
    const nbIdFirst = role === "bronze" ? nbIds[0] : null;
    const nbIdsOrNull = role === "bronze" ? nbIds : null;

    if (role === "none") {
      // ✅ 권한 제거: admin_roles 삭제 + bronze 매핑도 정리
      await supabaseAdmin.from("admin_roles").delete().eq("user_id", target);
      await supabaseAdmin.from("admin_bronze_noticeboards").delete().eq("user_id", target);

      await supabaseAdmin.from("admin_audit_logs").insert({
        actor_user_id: userId,
        actor_role: admin.role,
        action: "ROLE_REVOKE",
        target_user_id: target,
        details: { reason: reason || null },
      });

      return NextResponse.json({ ok: true }, { status: 200 });
    }

    // ✅ admin_roles 저장(복수 + 단일 호환 동시 저장)
    await supabaseAdmin.from("admin_roles").upsert({
      user_id: target,
      role,
      noticeboard_id: role === "bronze" ? nbIdFirst : null,
      noticeboard_ids: role === "bronze" ? nbIdsOrNull : null,
    });

    // ✅ bronze 매핑 테이블 동기화(안전장치)
    // - bronze가 아니면 매핑은 비워둠
    await supabaseAdmin.from("admin_bronze_noticeboards").delete().eq("user_id", target);

    if (role === "bronze") {
      const rows = nbIds.map((nid) => ({ user_id: target, noticeboard_id: nid }));
      await supabaseAdmin.from("admin_bronze_noticeboards").insert(rows);
    }

    await supabaseAdmin.from("admin_audit_logs").insert({
      actor_user_id: userId,
      actor_role: admin.role,
      action: "ROLE_SET",
      target_user_id: target,
      noticeboard_id: role === "bronze" ? nbIdFirst : null,
      details: {
        role,
        // ✅ 신규 기록(복수)
        noticeboard_ids: role === "bronze" ? nbIds : null,
        reason: reason || null,
      },
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "역할 변경 실패" }, { status: 500 });
  }
}
