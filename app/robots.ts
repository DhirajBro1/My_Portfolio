import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin/", "/BCT2083/admin", "/api/"],
      },
    ],
    sitemap: "https://dhirojpandit.com.np/sitemap.xml",
  };
}