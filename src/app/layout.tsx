import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ServiceWorker } from "@/components/service-worker";
import { WebVitals } from "@/components/web-vitals";
import localFont from "next/font/local";

const geist = localFont({ src: "./fonts/geist-latin.woff2", display: "swap", variable: "--font-ui" });

export const metadata: Metadata = {
  title: "Ruang Rizal",
  description: "Inbox dan kalender pribadi Rizal.",
  manifest: "/manifest.webmanifest",
  icons: { icon: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }, { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" }], apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Ruang Rizal" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f7fee7" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="id" className={geist.variable}><body><ServiceWorker /><WebVitals />{children}</body></html>;
}
