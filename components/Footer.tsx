// components/Footer.tsx
import Link from "next/link";

const INFO = {
  brandName: "플레이그라운드",
  ownerName: "김준영",
  businessNo: "106-23-52881",
  address: "충청남도 아산시 용화고길 30번길 32-7",
  email: "playgro1114@naver.com",
  phone: "010-7520-9132",
  privacyOfficer: "김준영(playgro1114@naver.com)",
};

function Row({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <div className="flex flex-wrap gap-x-2 gap-y-1 text-xs text-neutral-600">
      <span className="text-neutral-500">{label}</span>
      <span className="text-neutral-800">{value}</span>
    </div>
  );
}

export default function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-neutral-200 bg-white">
      <div className="mx-auto max-w-6xl px-4 py-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
          <div className="space-y-2">
            <div className="text-sm font-semibold text-neutral-900">{INFO.brandName}</div>

            <div className="space-y-1">
              <Row label="대표자" value={INFO.ownerName} />
              <Row label="사업자등록번호" value={INFO.businessNo} />
              <Row label="주소" value={INFO.address} />
              <Row label="대표번호" value={INFO.phone} />
              <Row label="이메일" value={INFO.email} />
              <Row label="개인정보보호책임자" value={INFO.privacyOfficer} />
            </div>

            <div className="pt-2 text-[11px] text-neutral-500">
              © {year} {INFO.brandName}. All rights reserved.
            </div>
          </div>

          <div className="flex flex-col gap-2 text-sm">
            <Link href="/terms" className="text-neutral-700 hover:underline">
              이용약관
            </Link>
            <Link href="/privacy" className="text-neutral-700 hover:underline">
              개인정보 처리방침
            </Link>
            <Link href="/notices" className="text-neutral-700 hover:underline">
              공지사항
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
