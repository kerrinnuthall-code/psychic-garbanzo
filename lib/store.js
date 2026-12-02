// Memory storage. Uses Upstash Redis (free tier) when configured,
// otherwise falls back to in-process memory (fine for local testing only).
import { Redis } from "@upstash/redis";

const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const redis = url && token ? new Redis({ url, token }) : null;

const mem = globalThis.__coachMem || (globalThis.__coachMem = new Map());
const MAX_SESSIONS = 15;

async function get(key) {
  if (redis) return await redis.get(key);
  return mem.get(key) ?? null;
}
async function set(key, value) {
  if (redis) return await redis.set(key, value);
  mem.set(key, value);
}

export const hasPersistentStore = !!redis;

export async function getMemory(userId) {
  const profile = (await get(`coach:${userId}:profile`)) || "";
  const sessions = (await get(`coach:${userId}:sessions`)) || [];
  return { profile, sessions };
}

export async function saveMemory(userId, { profile, session }) {
  const { sessions } = await getMemory(userId);
  const updated = [session, ...sessions].slice(0, MAX_SESSIONS);
  await set(`coach:${userId}:profile`, profile);
  await set(`coach:${userId}:sessions`, updated);
}
