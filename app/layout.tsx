// app/layout.tsx
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { Noto_Sans_KR, Noto_Serif_KR } from "next/font/google";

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

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko" className={`${notoSans.variable} ${notoSerif.variable}`}>
      {/* ✅ 네이버 서치어드바이저 사이트 인증 메타는 "head" 안에 있어야 해요 */}
      <head>
        <meta
          name="naver-site-verification"
          content="17d1f6939baf007d6d8d7c6038c83091b5df89a7"
        />
      </head>

      <body className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-6">
          {children}
        </main>
        <Footer />
      </body>
    </html>
  );
}
