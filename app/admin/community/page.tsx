// app/admin/community/page.tsx
"use client";

import { useEffect, useState } from "react";

type Noticeboard = {
  id: number;
  slug: string;
  name: string;
  group_key: string;
  is_active: boolean;
  sort_order: number;
  created_at?: string | null;
};

export default function AdminCommunityPage() {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<Noticeboard[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [slug, setSlug] = useState("");
  const [name, setName] = useState("");
  const [sortOrder, setSortOrder] = useState<number>(0);

  const load = async () => {
    setLoading(true);
    setErrorMsg(null);

    const res = await fetch("/api/admin/community/boards", { method: "GET" });
    const json = await res.json().catch(() => ({}));

    if (!res.ok) {
      setErrorMsg(json?.error ?? "불러오기 실패");
      setItems([]);
      setLoading(false);
      return;
    }

    setItems((json.items ?? []).filter((b: any) => b?.is_active === true));
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const create = async () => {
    setErrorMsg(null);

    const res = await fetch("/api/admin/community/boards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug, name, sort_order: sortOrder }),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErrorMsg(json?.error ?? "생성 실패");
      return;
    }

    setSlug("");
    setName("");
    setSortOrder(0);
    await load();
  };

  const remove = async (id: number) => {
    setErrorMsg(null);

    const res = await fetch(`/api/admin/community/boards/${id}`, { method: "DELETE" });
    const json = await res.json().catch(() => ({}));

    if (!res.ok) {
      setErrorMsg(json?.error ?? "삭제 실패");
      return;
    }

    await load();
  };

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <div className="mb-6">
        <div className="text-2xl font-bold text-neutral-900">커뮤니티 설정</div>
        <div className="mt-1 text-sm text-neutral-600">골드 운영자만 게시판 추가/삭제가 가능해요.</div>
      </div>

      <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
        <div className="text-lg font-semibold">게시판 추가</div>

        <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-3">
          <input
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="slug (예: free)"
            className="rounded-xl border border-neutral-200 px-3 py-2 text-sm"
          />
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="게시판 이름 (예: 자유 게시판)"
            className="rounded-xl border border-neutral-200 px-3 py-2 text-sm"
          />
          <input
            value={String(sortOrder)}
            onChange={(e) => setSortOrder(Number(e.target.value))}
            placeholder="정렬값"
            className="rounded-xl border border-neutral-200 px-3 py-2 text-sm"
          />
        </div>

        <button
          onClick={create}
          className="mt-3 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm shadow-sm hover:bg-neutral-50"
        >
          추가
        </button>

        {errorMsg ? <div className="mt-3 text-sm text-red-600">{errorMsg}</div> : null}
      </div>

      <div className="mt-6 rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
        <div className="text-lg font-semibold">커뮤니티 게시판 목록</div>

        {loading ? (
          <div className="mt-3 text-sm text-neutral-500">불러오는 중…</div>
        ) : items.length === 0 ? (
          <div className="mt-3 text-sm text-neutral-500">없어요.</div>
        ) : (
          <ul className="mt-3 divide-y divide-neutral-100">
            {items.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <div className="text-sm font-semibold text-neutral-900">{b.name}</div>
                  <div className="mt-1 text-xs text-neutral-500">
                    /{b.slug} · sort_order: {b.sort_order}
                  </div>
                </div>

                <button
                  onClick={() => remove(b.id)}
                  className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm text-red-600 shadow-sm hover:bg-neutral-50"
                >
                  삭제
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
