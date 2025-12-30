// app/api/admin/events/route.ts
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireAdminRole } from "@/lib/adminGuard";

type Status = "ongoing" | "completed";

export async function GET() {
  const { admin } = await requireAdminRole();
  if (!admin || admin.role !== "gold") {
    return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
  }

  const { data, error } = await supabaseAdmin
    .from("events")
    .select("id,title,content,status,author_id,created_at,updated_at")
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ items: data ?? [] });
}

export async function POST(req: Request) {
  const { userId, admin } = await requireAdminRole();
  if (!admin || admin.role !== "gold") {
    return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const title = String(body?.title ?? "").trim();
  const content = String(body?.content ?? "").trim();
  const status = String(body?.status ?? "ongoing") as Status;

  if (!title || !content) return NextResponse.json({ error: "title/content 필요" }, { status: 400 });
  if (status !== "ongoing" && status !== "completed") {
    return NextResponse.json({ error: "status 값이 올바르지 않아요." }, { status: 400 });
  }

  const { error } = await supabaseAdmin.from("events").insert({
    title,
    content,
    status,
    author_id: userId,
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function PATCH(req: Request) {
  const { admin } = await requireAdminRole();
  if (!admin || admin.role !== "gold") {
    return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const id = Number(body?.id);
  const title = body?.title != null ? String(body.title).trim() : null;
  const content = body?.content != null ? String(body.content).trim() : null;
  const status = body?.status != null ? String(body.status) : null;

  if (!Number.isFinite(id)) return NextResponse.json({ error: "id 필요" }, { status: 400 });
  if (status && status !== "ongoing" && status !== "completed") {
    return NextResponse.json({ error: "status 값이 올바르지 않아요." }, { status: 400 });
  }

  const patch: any = {};
  if (title != null) patch.title = title;
  if (content != null) patch.content = content;
  if (status != null) patch.status = status;

  const { error } = await supabaseAdmin.from("events").update(patch).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const { admin } = await requireAdminRole();
  if (!admin || admin.role !== "gold") {
    return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const id = Number(body?.id);
  if (!Number.isFinite(id)) return NextResponse.json({ error: "id 필요" }, { status: 400 });

  const { error } = await supabaseAdmin.from("events").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ ok: true });
}
