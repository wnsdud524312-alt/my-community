// app/privacy/page.tsx
import { SERVICE_NAME, TERMS_PRIVACY } from "@/lib/legalText";

export const metadata = {
  title: `개인정보 처리방침 | ${SERVICE_NAME}`,
};

export default function PrivacyPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-semibold tracking-tight">개인정보 처리방침</h1>
      <p className="mt-2 text-sm text-neutral-600">
        아래 내용은 회원가입 시 동의하는 개인정보 처리방침 전문이에요.
      </p>

      <div className="mt-6 rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
        <pre className="whitespace-pre-wrap text-sm leading-6 text-neutral-800">
          {TERMS_PRIVACY}
        </pre>
      </div>
    </div>
  );
}
