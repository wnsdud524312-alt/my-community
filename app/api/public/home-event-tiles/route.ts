// app/api/public/home-event-tiles/route.ts
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

type PublicTile = {
  slot: number;
  title: string;
  image_url: string;
  link_url: string | null;
};

export async function GET() {
  const { data, error } = await supabaseAdmin
    .from("home_event_tiles")
    .select("slot,title,image_url,link_url,is_active")
    .eq("is_active", true)
    .order("slot", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const items = (data ?? [])
    .map((r: any) => ({
      slot: Number(r.slot),
      title: String(r.title ?? ""),
      image_url: String(r.image_url ?? ""),
      link_url: r.link_url != null ? String(r.link_url) : null,
    }))
    .filter((r: PublicTile) => r.slot >= 1 && r.slot <= 4 && r.title && r.image_url);

  return NextResponse.json({ items });
}
