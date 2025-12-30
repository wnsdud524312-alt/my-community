"use client";

import Link from "next/link";
import { useState } from "react";
import { supabase } from "@/lib/supabaseClient";

function isSafeInput(v: string) {
  const trimmed = v.trim();
  if (trimmed.length < 3 || trimmed.length > 100) return false;
  const bad = /(<script|<\/script>|;|--|\b(drop|delete|insert|update|alter)\b)/i;
  return !bad.test(trimmed);
}

export default function LoginPage() {
  const [emailOrId, setEmailOrId] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);

    const id = emailOrId.trim();
    const pw = password;

    if (!isSafeInput(id)) return setMsg("아이디(또는 이메일) 형식이 올바르지 않아요.");
    if (pw.length < 8 || pw.length > 72) return setMsg("비밀번호는 8~72자여야 해요.");

    setLoading(true);

    const { error } = await supabase.auth.signInWithPassword({
      email: id.includes("@") ? id : `${id}@id.local`,
      password: pw,
    });

    if (error) {
      setLoading(false);
      setMsg("로그인에 실패했어요. 입력값을 확인해 주세요.");
      return;
    }

    // ✅ 여기서 “차단이면 로그인 못하게” 완성
    try {
      const res = await fetch("/api/auth/block-check", { cache: "no-store" });
      const json = await res.json();

      if (res.ok && json?.blocked) {
        await supabase.auth.signOut();

        const until = json?.blocked_until;
        const reason = json?.reason;

        setLoading(false);
        setMsg(
          until === null
            ? `차단된 계정이에요.${reason ? ` (${reason})` : ""}`
            : `정지된 계정이에요. 해제 시각: ${until}${reason ? ` (${reason})` : ""}`
        );
        return;
      }
    } catch {
      // block-check 실패해도 로그인 자체는 유지(서버 이슈)
    }

    setLoading(false);
    window.location.href = "/";
  };

  return (
    <div className="min-h-[calc(100vh-64px)] flex items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-xl border border-neutral-200 bg-white p-6 shadow-sm">
        <div className="mb-4">
          <div className="text-xl font-semibold">로그인</div>
          <div className="text-sm text-neutral-500">아이디(또는 이메일)로 로그인해요.</div>
        </div>

        {msg && (
          <div className="mb-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {msg}
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-3">
          <input
            className="w-full rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm"
            placeholder="아이디 또는 이메일"
            value={emailOrId}
            onChange={(e) => setEmailOrId(e.target.value)}
            disabled={loading}
          />
          <input
            className="w-full rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm"
            placeholder="비밀번호"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={loading}
          />

          <button
            className="w-full rounded-md border border-neutral-200 bg-neutral-900 px-3 py-2 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-60"
            disabled={loading}
            type="submit"
          >
            {loading ? "로그인 중..." : "로그인"}
          </button>

          {/* ✅ 비밀번호 찾기 */}
          <div className="pt-1 text-center">
            <Link href="/forgot-password" className="text-sm text-neutral-600 underline underline-offset-4">
              비밀번호를 잊으셨나요?
            </Link>
          </div>

          <div className="pt-2 text-center text-sm text-neutral-600">
            아직 계정이 없나요?{" "}
            <Link href="/signup" className="font-medium text-neutral-900 underline underline-offset-4">
              회원가입
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
