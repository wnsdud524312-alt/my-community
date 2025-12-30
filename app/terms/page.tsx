// app/terms/page.tsx
import { SERVICE_NAME, TERMS_TOS } from "@/lib/legalText";

export const metadata = {
  title: `이용약관 | ${SERVICE_NAME}`,
};

export default function TermsPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-semibold tracking-tight">이용약관</h1>
      <p className="mt-2 text-sm text-neutral-600">
        아래 내용은 회원가입 시 동의하는 이용약관 전문이에요.
      </p>

      <div className="mt-6 rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
        <pre className="whitespace-pre-wrap text-sm leading-6 text-neutral-800">
          {TERMS_TOS}
        </pre>
      </div>
    </div>
  );
}
