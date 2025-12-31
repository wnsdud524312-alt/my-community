// app/sitemap.ts
import { MetadataRoute } from "next";

const BASE_URL = "https://playground14.com"; // ← 실제 도메인으로 변경

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  return [
    // ✅ 메인
    {
      url: `${BASE_URL}/`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 1.0,
    },

    // ✅ 커뮤니티 핵심
    {
      url: `${BASE_URL}/community`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
    },

    // ✅ 구인구직 (SEO 중요)
    {
      url: `${BASE_URL}/boards/jobs`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
    },

    // ✅ 일반 게시판들
    {
      url: `${BASE_URL}/boards/free`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/boards/talk`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.8,
    },

    // ✅ 포트폴리오 (고객용, 주기 낮음)
    {
      url: `${BASE_URL}/portfolio`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.6,
    },

    // ✅ 이벤트
    {
      url: `${BASE_URL}/events`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.6,
    },
  ];
}
