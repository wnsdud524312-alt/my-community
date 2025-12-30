// app/api/admin/inquiries/route.ts
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireAdminRole } from "@/lib/adminGuard";

type InquiryRow = {
  id: number;
  user_id: string;
  title: string;
  status: "pending" | "answered" | "closed";
  created_at: string;
  updated_at: string;
  answered_at: string | null;
  answered_by: string | null;
  // ✅ 추가: 관리자 목록 편의용
  user_nickname_full?: string | null;
};

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const status = (url.searchParams.get("status") ?? "pending").trim();

    const { admin } = await requireAdminRole();
    if (!admin) return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
    if (admin.role !== "gold" && admin.role !== "silver")
      return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });

    const allowed = new Set(["pending", "answered", "closed", "all"]);
    const picked = allowed.has(status) ? status : "pending";

    let q = supabaseAdmin
      .from("inquiries")
      .select("id,user_id,title,status,created_at,updated_at,answered_at,answered_by")
      .order("id", { ascending: false })
      .limit(200);

    if (picked !== "all") q = q.eq("status", picked);

    const { data: inquiriesRaw, error } = await q;
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    const inquiries = (inquiriesRaw ?? []) as InquiryRow[];

    // ✅ 닉네임 붙이기: 조인 대신 2번 쿼리로 안전하게 처리 (덤프에 profiles.nickname_full 존재)
    const userIds = Array.from(new Set(inquiries.map((x) => x.user_id).filter(Boolean)));

    let nicknameMap = new Map<string, string | null>();
    if (userIds.length) {
      const { data: profs, error: pErr } = await supabaseAdmin
        .from("profiles")
        .select("id,nickname_full")
        .in("id", userIds);

      if (pErr) return NextResponse.json({ error: pErr.message }, { status: 400 });

      for (const p of profs ?? []) {
        nicknameMap.set((p as any).id, (p as any).nickname_full ?? null);
      }
    }

    const inquiriesWithNick = inquiries.map((it) => ({
      ...it,
      user_nickname_full: nicknameMap.get(it.user_id) ?? null,
    }));

    // ✅ 메시지까지 같이 내려줌 (관리자 상세 보기)
    const ids = inquiriesWithNick.map((x) => x.id).filter(Boolean);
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

    return NextResponse.json({ ok: true, inquiries: inquiriesWithNick, messages }, { status: 200 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "문의 목록 조회 실패" }, { status: 500 });
  }
}
