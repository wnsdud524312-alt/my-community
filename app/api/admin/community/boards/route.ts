// app/api/admin/community/boards/route.ts
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireAdminRole } from "@/lib/adminGuard";

export async function GET() {
  const { admin } = await requireAdminRole();
  if (!admin || admin.role !== "gold") {
    return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
  }

  const { data, error } = await supabaseAdmin
    .from("noticeboard")
    .select("id, slug, name, is_active")
    .eq("group_key", "community")
    .eq("is_active", true)
    .order("id");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ items: data ?? [] });
}

export async function POST(req: Request) {
  const { admin } = await requireAdminRole();
  if (!admin || admin.role !== "gold") {
    return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
  }

  const body = await req.json();
  const slug = String(body.slug ?? "").trim();
  const name = String(body.name ?? "").trim();

  if (!slug || !name) {
    return NextResponse.json({ error: "slug/name 필요" }, { status: 400 });
  }

  const { error } = await supabaseAdmin.from("noticeboard").insert({
    slug,
    name,
    group_key: "community",
    is_active: true,
  });

  if (error) {
    return NextResponse.json({ error: "생성 실패" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
