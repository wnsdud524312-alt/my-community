// app/robots.ts
import { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/login",
          "/signup",
          "/mypage",
          "/api",
        ],
      },
    ],
    sitemap: "https://playground14.com/sitemap.xml",
  };
}
