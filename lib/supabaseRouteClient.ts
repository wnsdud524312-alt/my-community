// lib/supabaseRouteClient.ts
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

export async function createRouteClient() {
  // ✅ 너 프로젝트 타입 기준: cookies()가 Promise로 잡히므로 await가 필요
  const cookieStore: any = await cookies();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

  return createServerClient(url, anon, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const c of cookiesToSet) {
            cookieStore.set(c.name, c.value, c.options);
          }
        } catch {
          // 일부 환경에서 set이 막혀있을 수 있어 무시
        }
      },
    },
  });
}

export async function getSessionUserOrThrow() {
  const supabase = await createRouteClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data?.user) throw new Error("로그인이 필요해요.");
  return { supabase, user: data.user };
}
