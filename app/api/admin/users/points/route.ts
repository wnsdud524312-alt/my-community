// app/api/admin/users/points/route.ts
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireAdminRole } from "@/lib/adminGuard";

type PostBody = {
  target_user_id: string;
  amount: number; // +지급 / -회수
};

// ✅ notifications.post_id FK 대응용 “시스템 포인트 알림 게시글”을 1개 생성/재사용
// ⚠️ posts insert 시 포인트 트리거가 point_events에 기록할 수 있으므로
//     author/user_id를 NULL로 두면 point_events.user_id NOT NULL 위반이 날 수 있음
// ✅ 그래서 시스템 포스트 작성자를 "현재 운영자(userId)"로 설정
async function getOrCreateSystemPointsPostId(actorUserId: string) {
  const { data: existing, error: exErr } = await supabaseAdmin
    .from("posts")
    .select("id")
    .eq("title", "__system_points_notifications__")
    .order("id", { ascending: true })
    .limit(1);

  if (exErr) throw new Error(exErr.message);

  const exId = (existing as any[] | null)?.[0]?.id;
  if (exId) return Number(exId);

  // noticeboard_id
  const { data: nbRow, error: nbErr } = await supabaseAdmin
    .from("noticeboard")
    .select("id")
    .eq("is_active", true)
    .order("id", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (nbErr) throw new Error(nbErr.message);
  const noticeboard_id = Number((nbRow as any)?.id ?? 0);
  if (!Number.isFinite(noticeboard_id) || noticeboard_id <= 0) {
    throw new Error("noticeboard에서 사용할 수 있는 id를 찾지 못했어요.");
  }

  // jobs_category_id
  const { data: jcRow, error: jcErr } = await supabaseAdmin
    .from("jobs_categories")
    .select("id")
    .eq("is_active", true)
    .order("id", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (jcErr) throw new Error(jcErr.message);
  const jobs_category_id = Number((jcRow as any)?.id ?? 0);
  if (!Number.isFinite(jobs_category_id) || jobs_category_id <= 0) {
    throw new Error("jobs_categories에서 사용할 수 있는 id를 찾지 못했어요.");
  }

  // 운영자 닉네임(있으면)
  let author_nickname: string | null = null;
  try {
    const { data: prof } = await supabaseAdmin
      .from("profiles")
      .select("nickname_full")
      .eq("id", actorUserId)
      .maybeSingle();
    author_nickname = ((prof as any)?.nickname_full ?? null) as string | null;
  } catch {
    // ignore
  }

  const { data: created, error: cErr } = await supabaseAdmin
    .from("posts")
    .insert({
      noticeboard_id,
      jobs_category_id,
      title: "__system_points_notifications__",
      content: "포인트 알림 전용 시스템 게시글입니다. (자동 생성)",
      is_notice: true,
      notice_scope: "board",

      author_id: actorUserId,
      user_id: actorUserId,
      author_nickname: author_nickname ?? "관리자",

      youtube_url: null,
      image_url: null,
      author_code: null,
      media_images: [],
      media_youtubes: [],

      is_removed_by_admin: false,
      removed_at: null,
      removed_by: null,
      removed_reason: null,

      is_hidden_by_reports: false,
      hidden_at: null,
      hidden_reason: null,
    })
    .select("id")
    .single();

  if (cErr) throw new Error(cErr.message);

  const newId = Number((created as any)?.id ?? 0);
  if (!Number.isFinite(newId) || newId <= 0) throw new Error("시스템 포스트 생성에 실패했어요.");
  return newId;
}

export async function GET(req: Request) {
  try {
    const { admin } = await requireAdminRole();
    if (!admin) return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
    if (admin.role === "bronze") return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });

    const url = new URL(req.url);
    const target_user_id = String(url.searchParams.get("user_id") ?? "").trim();
    if (!target_user_id) return NextResponse.json({ error: "user_id가 필요해요." }, { status: 400 });

    const { data, error } = await supabaseAdmin
      .from("point_transactions")
      .select("id,user_id,amount,action,ref_post_id,ref_comment_id,ref_like_id,from_user_id,created_at")
      .eq("user_id", target_user_id)
      .order("id", { ascending: false })
      .limit(20);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ items: data ?? [] });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "오류" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { userId, admin } = await requireAdminRole();
    if (!admin) return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
    if (admin.role === "bronze") return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
    if (!userId) return NextResponse.json({ error: "로그인이 필요해요." }, { status: 401 });

    const body = (await req.json().catch(() => ({}))) as Partial<PostBody>;
    const target_user_id = String(body?.target_user_id ?? "").trim();
    const amountRaw = Number(body?.amount ?? 0);

    if (!target_user_id) return NextResponse.json({ error: "target_user_id가 필요해요." }, { status: 400 });
    if (!Number.isFinite(amountRaw) || amountRaw === 0)
      return NextResponse.json({ error: "amount는 0이 아니어야 해요." }, { status: 400 });

    const amount = Math.trunc(amountRaw);
    if (amount === 0) return NextResponse.json({ error: "amount는 0이 아니어야 해요." }, { status: 400 });

    const action = amount > 0 ? "admin_grant" : "admin_deduct";

    // 1) 거래 내역 insert (트리거가 user_points.balance 갱신)
    const { data: tx, error: txErr } = await supabaseAdmin
      .from("point_transactions")
      .insert({
        user_id: target_user_id,
        amount,
        action,
        from_user_id: userId,
        ref_post_id: null,
        ref_comment_id: null,
        ref_like_id: null,
      })
      .select("id")
      .single();

    if (txErr) return NextResponse.json({ error: txErr.message }, { status: 500 });

    // 2) notifications.post_id FK 대응: 실존 posts.id 확보
    const systemPostId = await getOrCreateSystemPointsPostId(userId);

    // 3) 알림 insert
    // ✅ type: 허용값("comment")
    // ✅ board_slug에 금액 인코딩: "points:+10" / "points:-50"
    // ✅ comment_id는 FK 있으니 NULL 유지
    const board_slug = `points:${amount}`;

    const { error: nErr } = await supabaseAdmin.from("notifications").insert({
      user_id: target_user_id,
      actor_id: userId,
      type: "comment",
      board_slug,
      post_id: systemPostId,
      comment_id: null, // ✅ FK 위반 방지
      is_read: false,
    });

    if (nErr) return NextResponse.json({ error: nErr.message }, { status: 500 });

    // (옵션) 잔액 반환
    const { data: pRow } = await supabaseAdmin
      .from("user_points")
      .select("balance")
      .eq("user_id", target_user_id)
      .maybeSingle();

    const balance = Number((pRow as any)?.balance ?? 0);

    return NextResponse.json({ ok: true, tx_id: tx?.id ?? null, balance });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "오류" }, { status: 500 });
  }
}
