"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";

type Board = { id: number; slug: string; name: string };

export default function BoardsPage() {
  const [boards, setBoards] = useState<Board[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function run() {
      const { data, error } = await supabase
        .from("boards")
        .select("id, slug, name")
        .order("id", { ascending: true });

      if (error) setError(error.message);
      else setBoards((data ?? []) as Board[]);
    }
    run();
  }, []);

  return (
    <main className="space-y-4">
      <h1 className="text-2xl font-bold">게시판 목록(DB)</h1>

      {error && (
        <p className="rounded-md border border-red-300 bg-red-50 p-3 text-sm">
          오류: {error}
        </p>
      )}

      <ul className="space-y-2">
        {boards.map((b) => (
          <li key={b.id}>
            <Link className="hover:underline" href={`/boards/${b.slug}`}>
              {b.name} ({b.slug})
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
