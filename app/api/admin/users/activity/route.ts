// app/api/admin/users/activity/route.ts
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireAdminRole } from "@/lib/adminGuard";

export async function GET(req: Request) {
  try {
    const { admin } = await requireAdminRole();
    if (!admin) return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
    if (admin.role === "bronze") return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });

    const url = new URL(req.url);
    const userId = String(url.searchParams.get("user_id") ?? "").trim();
    if (!userId) return NextResponse.json({ error: "user_id가 필요해요." }, { status: 400 });

    const page = Math.max(1, Number(url.searchParams.get("page") ?? "1"));
    const pageSize = Math.min(50, Math.max(1, Number(url.searchParams.get("pageSize") ?? "20")));
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const { data: posts, error: pErr } = await supabaseAdmin
      .from("posts")
      .select("id,noticeboard_id,title,created_at,is_removed_by_admin,is_hidden_by_reports")
      .eq("author_id", userId)
      .order("created_at", { ascending: false })
      .range(from, to);

    if (pErr) return NextResponse.json({ error: pErr.message }, { status: 500 });

    const { data: comments, error: cErr } = await supabaseAdmin
      .from("post_comments")
      .select("id,post_id,created_at,is_removed_by_admin,is_hidden_by_reports,content")
      .eq("author_id", userId)
      .order("created_at", { ascending: false })
      .range(from, to);

    if (cErr) return NextResponse.json({ error: cErr.message }, { status: 500 });

    return NextResponse.json({ posts: posts ?? [], comments: comments ?? [] }, { status: 200 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "오류" }, { status: 500 });
  }
}
