import "server-only";

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
  backend?: "redis" | "memory";
};

type BucketEntry = {
  count: number;
  resetAt: number;
};

const buckets = new Map<string, BucketEntry>();
const MAX_BUCKETS = 25000;

export function getClientIp(request: Request): string {
  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp.slice(0, 64);
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);
  return "127.0.0.1";
}

/**
 * Synchronous in-memory sliding-window rate limiter with partial LRU eviction.
 * Used directly in local/single-node mode and as fail-safe fallback for Redis.
 */
export function checkRateLimit(
  key: string,
  maxAttempts: number,
  windowMs: number,
): RateLimitResult {
  const now = Date.now();

  if (buckets.size > MAX_BUCKETS) {
    for (const [k, entry] of buckets.entries()) {
      if (entry.resetAt <= now) buckets.delete(k);
    }
    if (buckets.size > MAX_BUCKETS) {
      const evictCount = Math.max(1, Math.floor(MAX_BUCKETS * 0.2));
      let evicted = 0;
      for (const k of buckets.keys()) {
        buckets.delete(k);
        evicted += 1;
        if (evicted >= evictCount) break;
      }
    }
  }

  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return {
      allowed: true,
      remaining: Math.max(0, maxAttempts - 1),
      retryAfterSec: Math.ceil(windowMs / 1000),
      backend: "memory",
    };
  }

  if (current.count >= maxAttempts) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
      backend: "memory",
    };
  }

  current.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, maxAttempts - current.count),
    retryAfterSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    backend: "memory",
  };
}

/**
 * Distributed cross-instance rate limiter backed by Upstash Redis REST API
 * (`UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`).
 * Automatically fails safe to local LRU memory if Redis is unset or unreachable.
 */
export async function checkRateLimitAsync(
  key: string,
  maxAttempts: number,
  windowMs: number,
): Promise<RateLimitResult> {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, "");
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (!redisUrl || !redisToken) {
    return checkRateLimit(key, maxAttempts, windowMs);
  }

  const windowBucket = Math.floor(Date.now() / windowMs);
  const redisKey = `arahin:rl:${key}:${windowBucket}`;
  const ttlSec = Math.max(1, Math.ceil(windowMs / 1000));

  try {
    const res = await fetch(`${redisUrl}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${redisToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", redisKey],
        ["EXPIRE", redisKey, String(ttlSec + 5), "NX"],
      ]),
      signal: AbortSignal.timeout(1500),
    });

    if (!res.ok) {
      return checkRateLimit(key, maxAttempts, windowMs);
    }

    const body = (await res.json()) as { result?: number }[];
    const count = Number(body?.[0]?.result);
    if (!Number.isFinite(count) || count < 1) {
      return checkRateLimit(key, maxAttempts, windowMs);
    }

    const msLeft = (windowBucket + 1) * windowMs - Date.now();
    const retryAfterSec = Math.max(1, Math.ceil(msLeft / 1000));
    return {
      allowed: count <= maxAttempts,
      remaining: Math.max(0, maxAttempts - count),
      retryAfterSec,
      backend: "redis",
    };
  } catch {
    // Fail-safe to in-memory limiter if Redis encounters transient network failure
    return checkRateLimit(key, maxAttempts, windowMs);
  }
}
