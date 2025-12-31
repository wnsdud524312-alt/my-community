// app/layout.tsx
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { Noto_Sans_KR, Noto_Serif_KR } from "next/font/google";
import type { Metadata } from "next";

const notoSans = Noto_Sans_KR({
  subsets: ["latin"],
  variable: "--font-noto-sans",
  display: "swap",
});

const notoSerif = Noto_Serif_KR({
  subsets: ["latin"],
  variable: "--font-noto-serif",
  display: "swap",
});

// ✅ 사이트 제목/설명 + Open Graph(공유 미리보기) + 네이버 인증(메타)
export const metadata: Metadata = {
  title: "플레이그라운드 | 크리에이터를 위한 커뮤니티 플랫폼",
  description:
    "크리에이터와 편집자, 썸네일러, 스태프, 그리고 팬이 함께 소통하는 커뮤니티입니다. 구인구직 게시판, 이벤트, 공지, 문의 기능으로 크리에이터 활동과 팀 운영을 지원합니다.",

  openGraph: {
    title: "플레이그라운드 | 크리에이터·편집자·썸네일러 커뮤니티",
    description:
      "크리에이터와 편집자, 썸네일러, 스태프를 위한 커뮤니티 플랫폼. 구인구직, 게시판, 이벤트 기능으로 협업과 소통을 이어갑니다.",
    type: "website",
    locale: "ko_KR",
    siteName: "플레이그라운드",
    // ✅ OG 이미지가 있으면 공유 미리보기 퀄리티가 확 좋아져요(선택)
    // images: [
    //   {
    //     url: "https://YOUR_DOMAIN/og-image.png",
    //     width: 1200,
    //     height: 630,
    //     alt: "플레이그라운드 커뮤니티",
    //   },
    // ],
  },

  // ✅ naver-site-verification은 Next.js metadata.other로 head에 들어갑니다.
  other: {
    "naver-site-verification": "17d1f6939baf007d6d8d7c6038c83091b5df89a7",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={`${notoSans.variable} ${notoSerif.variable}`}>
      <body className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-6">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
