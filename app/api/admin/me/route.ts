// app/api/admin/me/route.ts
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { getSessionUserOrThrow } from "@/lib/supabaseRouteClient";

export async function GET() {
  try {
    const { user } = await getSessionUserOrThrow();

    const { data, error } = await supabaseAdmin
      .from("admin_roles")
      .select("role, noticeboard_id, noticeboard_ids")
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) return NextResponse.json({ admin: null }, { status: 200 });
    return NextResponse.json({ admin: data ?? null }, { status: 200 });
  } catch {
    return NextResponse.json({ admin: null }, { status: 200 });
  }
}
