"use client";

import Link from "next/link";
import { useState } from "react";
import { supabase } from "@/lib/supabaseClient";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [type, setType] = useState<"info" | "success" | "error">("info");
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);

    const v = email.trim();
    if (!v || !v.includes("@")) {
      setType("error");
      setMsg("이메일을 입력해 주세요.");
      return;
    }

    setLoading(true);
    try {
      const redirectTo = `${window.location.origin}/reset-password`;

      const { error } = await supabase.auth.resetPasswordForEmail(v, {
        redirectTo,
      });

      if (error) {
        setType("error");
        setMsg(error.message ?? "요청에 실패했어요.");
        setLoading(false);
        return;
      }

      // 보안상 존재 여부를 구체적으로 말하지 않음
      setType("success");
      setMsg("이메일이 등록되어 있다면 비밀번호 재설정 링크를 전송했어요. 메일함을 확인해 주세요.");
      setLoading(false);
    } catch {
      setType("error");
      setMsg("요청 중 오류가 발생했어요.");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-64px)] flex items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-xl border border-neutral-200 bg-white p-6 shadow-sm">
        <div className="mb-4">
          <div className="text-xl font-semibold">비밀번호 찾기</div>
          <div className="text-sm text-neutral-500">가입한 이메일로 재설정 링크를 보내요.</div>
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
            className="w-full rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm"
            placeholder="이메일"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={loading}
          />

          <button
            className="w-full rounded-md border border-neutral-200 bg-neutral-900 px-3 py-2 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-60"
            disabled={loading}
            type="submit"
          >
            {loading ? "전송 중..." : "재설정 링크 보내기"}
          </button>

          <div className="pt-2 text-center text-sm text-neutral-600">
            <Link href="/login" className="underline underline-offset-4">
              로그인으로 돌아가기
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
