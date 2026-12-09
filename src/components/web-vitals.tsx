"use client";

import { useReportWebVitals } from "next/web-vitals";

type StoredMetric = { page: "today" | "inbox" | "other"; name: string; value: number; rating: string; delta: number; navigationType: string; recordedAt: number };

function saveMetric(metric: { name: string; value: number; rating: string; delta: number; navigationType: string }) {
  try {
    const key = "ruang-rizal:web-vitals:v1";
    const previous = JSON.parse(localStorage.getItem(key) || "[]") as StoredMetric[];
    const page = location.pathname.startsWith("/today") ? "today" : location.pathname.startsWith("/inbox") ? "inbox" : "other";
    previous.push({ ...metric, page, recordedAt: Date.now() });
    localStorage.setItem(key, JSON.stringify(previous.slice(-100)));
  } catch { /* Metrics are local-only and optional; storage may be unavailable. */ }
}

export function WebVitals() {
  useReportWebVitals(saveMetric);
  return null;
}
