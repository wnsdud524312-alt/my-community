// components/Header.tsx
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

type Board = {
  id: number;
  slug: string;
  name: string;
};

export default function Header() {
  const [boards, setBoards] = useState<Board[]>([]);
  const [loadingBoards, setLoadingBoards] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  // 로그인 상태 감지 (Supabase Auth)
  useEffect(() => {
    let mounted = true;

    const init = async () => {
      const { data } = await supabase.auth.getSession();
      if (mounted) setIsLoggedIn(!!data.session);

      const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
        if (mounted) setIsLoggedIn(!!session);
      });

      return () => sub.subscription.unsubscribe();
    };

    let cleanup: undefined | (() => void);
    init().then((fn) => (cleanup = fn));

    return () => {
      mounted = false;
      cleanup?.();
    };
  }, []);

  // 게시판 목록 불러오기
  useEffect(() => {
    const fetchBoards = async () => {
      setLoadingBoards(true);

      const { data, error } = await supabase
        .from("boards")
        .select("id, slug, name")
        .order("id", { ascending: true });

      if (error) {
        console.error("boards fetch error:", error);
        setBoards([]);
      } else {
        setBoards((data ?? []) as Board[]);
      }

      setLoadingBoards(false);
    };

    fetchBoards();
  }, []);

  return (
    <header className="w-full border-b border-neutral-200">
      {/* Top Header */}
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
        {/* Left: Logo */}
        <Link href="/" className="flex items-center gap-2">
          <span
            className="text-xl font-semibold tracking-tight"
            style={{ fontFamily: "var(--font-brand)" }}
          >
            playground
          </span>
        </Link>

        {/* Right: Login / MyPage */}
        <div className="flex items-center gap-2">
          {isLoggedIn ? (
            <Link
              href="/mypage"
              className="rounded-md border border-neutral-300 px-3 py-2 text-sm hover:bg-neutral-100"
            >
              마이페이지
            </Link>
          ) : (
            <Link
              href="/login"
              className="rounded-md bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-800"
            >
              로그인
            </Link>
          )}
        </div>
      </div>

      {/* Boards Nav Bar */}
      <nav className="w-full bg-black">
        <div className="mx-auto flex max-w-6xl items-center justify-center gap-2 overflow-x-auto px-4 py-2">
          {loadingBoards ? (
            <span className="text-sm text-white/70">게시판 불러오는 중…</span>
          ) : boards.length === 0 ? (
            <span className="text-sm text-white/70">게시판이 없습니다</span>
          ) : (
            boards.map((b) => (
              <Link
                key={b.id}
                href={`/boards/${b.slug}`}
                className="shrink-0 rounded-md px-3 py-2 text-sm text-white transition-colors hover:bg-white hover:text-black"
              >
                {b.name}
              </Link>
            ))
          )}
        </div>
      </nav>
    </header>
  );
}
