"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

export default function ResetPasswordPage() {
  const [checking, setChecking] = useState(true);
  const [hasSession, setHasSession] = useState(false);

  const [pw1, setPw1] = useState("");
  const [pw2, setPw2] = useState("");

  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [type, setType] = useState<"info" | "success" | "error">("info");

  useEffect(() => {
    let mounted = true;

    (async () => {
      // ✅ 링크로 들어오면 URL에서 세션이 잡히는 흐름(브라우저 클라이언트)
      const { data } = await supabase.auth.getSession();
      if (!mounted) return;

      setHasSession(!!data.session);
      setChecking(false);
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);

    const a = pw1.trim();
    const b = pw2.trim();

    if (!a || !b) {
      setType("error");
      setMsg("새 비밀번호를 입력해 주세요.");
      return;
    }
    if (a !== b) {
      setType("error");
      setMsg("비밀번호 확인이 일치하지 않아요.");
      return;
    }
    if (a.length < 8) {
      setType("error");
      setMsg("비밀번호는 8자 이상으로 해주세요.");
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: a });

      if (error) {
        setType("error");
        setMsg(error.message ?? "변경에 실패했어요.");
        setLoading(false);
        return;
      }

      setType("success");
      setMsg("비밀번호가 변경됐어요. 로그인해 주세요.");

      // 세션 정리 후 로그인으로
      await supabase.auth.signOut();
      setLoading(false);
    } catch {
      setType("error");
      setMsg("변경 중 오류가 발생했어요.");
      setLoading(false);
    }
  };

  if (checking) {
    return <div className="text-sm text-neutral-600 p-6">불러오는 중…</div>;
  }

  if (!hasSession) {
    return (
      <div className="min-h-[calc(100vh-64px)] flex items-center justify-center px-4">
        <div className="w-full max-w-sm rounded-xl border border-neutral-200 bg-white p-6 shadow-sm">
          <div className="text-xl font-semibold">링크가 만료됐어요</div>
          <div className="mt-2 text-sm text-neutral-600">
            비밀번호 재설정 링크가 만료되었거나 유효하지 않아요.
          </div>
          <div className="mt-4 flex gap-2">
            <Link
              href="/forgot-password"
              className="rounded-md bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-800"
            >
              다시 요청하기
            </Link>
            <Link
              href="/login"
              className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
            >
              로그인
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-64px)] flex items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-xl border border-neutral-200 bg-white p-6 shadow-sm">
        <div className="mb-4">
          <div className="text-xl font-semibold">비밀번호 재설정</div>
          <div className="text-sm text-neutral-500">새 비밀번호를 입력해 주세요.</div>
        </div>

        {msg && (
          <div
            className={`mb-3 rounded-md border p-3 text-sm ${
              type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : type === "error"
                ? "border-red-200 bg-red-50 text-red-700"
                : "border-neutral-200 bg-neutral-50 text-neutral-700"
            }`}
          >
            {msg}
          </div>
        )}

        <form onSubmit={submit} className="space-y-3">
          <input
            type="password"
            className="w-full rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm"
            placeholder="새 비밀번호 (8자 이상)"
            value={pw1}
            onChange={(e) => setPw1(e.target.value)}
            disabled={loading}
          />
          <input
            type="password"
            className="w-full rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm"
            placeholder="새 비밀번호 확인"
            value={pw2}
            onChange={(e) => setPw2(e.target.value)}
            disabled={loading}
          />

          <button
            className="w-full rounded-md border border-neutral-200 bg-neutral-900 px-3 py-2 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-60"
            disabled={loading}
            type="submit"
          >
            {loading ? "변경 중..." : "비밀번호 변경"}
          </button>

          <div className="pt-2 text-center text-sm text-neutral-600">
            <Link href="/login" className="underline underline-offset-4">
              로그인으로 이동
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
