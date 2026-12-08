import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export function oauthState(userId: string) {
  const nonce = randomBytes(32).toString("base64url");
  const body = `${nonce}.${userId}`;
  const signature = createHmac("sha256", stateSecret()).update(body).digest("base64url");
  return { state: nonce, cookie: `${body}.${signature}` };
}

function encryptionSecret() {
  const value = process.env.APP_ENCRYPTION_KEY;
  if (!value || !/^[a-f0-9]{64}$/i.test(value)) throw new Error("APP_ENCRYPTION_KEY belum valid.");
  return Buffer.from(value, "hex");
}

function stateSecret() {
  return createHmac("sha256", encryptionSecret()).update("ruang-rizal:oauth-state:v1").digest();
}

export function verifyOAuthState(cookie: string | undefined, state: string | null, userId: string) {
  if (!cookie || !state) return false;
  const parts = cookie.split(".");
  if (parts.length !== 3 || parts[0] !== state || parts[1] !== userId) return false;
  const expected = createHmac("sha256", stateSecret()).update(`${parts[0]}.${parts[1]}`).digest();
  let received: Buffer;
  try { received = Buffer.from(parts[2], "base64url"); } catch { return false; }
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export function appUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
}
