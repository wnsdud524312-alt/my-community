import Link from "next/link";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <div className="mb-6 flex items-center justify-between">
        <div className="text-xl font-semibold">운영자 페이지</div>
        <Link href="/" className="text-sm text-neutral-600 hover:underline">
          ← 메인으로
        </Link>
      </div>

      {children}
    </div>
  );
}
