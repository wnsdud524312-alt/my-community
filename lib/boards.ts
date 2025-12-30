// lib/boards.ts
import { supabase } from "@/lib/supabaseClient";

export async function getJobsNoticeboardId(): Promise<number | null> {
  const { data, error } = await supabase
    .from("noticeboard")
    .select("id")
    .eq("slug", "jobs")
    .eq("is_active", true)
    .maybeSingle();

  if (error) return null;
  return (data as any)?.id ?? null;
}
