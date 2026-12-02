// Simple private login. Users come from the APP_USERS env var:
//   APP_USERS="Kerrin:some-long-password,Narelle:another-password"
// Sessions are a signed cookie. Swap for proper auth (e.g. Clerk/Supabase) if you commercialise.
import crypto from "crypto";
import { cookies } from "next/headers";

const COOKIE = "coach_session";

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET is not set");
  return s;
}

export function getUsers() {
  return (process.env.APP_USERS || "")
    .split(",")
    .map((pair) => pair.trim())
    .filter(Boolean)
    .map((pair) => {
      const i = pair.indexOf(":");
      return { name: pair.slice(0, i).trim(), password: pair.slice(i + 1) };
    });
}

function sign(value) {
  return crypto.createHmac("sha256", secret()).update(value).digest("hex");
}

function safeEqual(a, b) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

export function checkLogin(username, password) {
  const user = getUsers().find((u) => u.name.toLowerCase() === String(username || "").trim().toLowerCase());
  if (!user || !safeEqual(user.password, String(password || ""))) return null;
  return user.name;
}

export async function setSession(name) {
  const value = `${encodeURIComponent(name)}.${sign(name)}`;
  (await cookies()).set(COOKIE, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 90,
  });
}

export async function clearSession() {
  (await cookies()).delete(COOKIE);
}

export async function currentUser() {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const dot = raw.lastIndexOf(".");
  const name = decodeURIComponent(raw.slice(0, dot));
  const sig = raw.slice(dot + 1);
  if (!safeEqual(sig, sign(name))) return null;
  if (!getUsers().some((u) => u.name === name)) return null;
  return name;
}

export function userId(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}
