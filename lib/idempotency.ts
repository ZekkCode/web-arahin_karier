type CachedIdempotentEntry = {
  payload: unknown;
  expiresAt: number;
};

const memoryStore = new Map<string, CachedIdempotentEntry>();
const MAX_KEYS = 5000;
const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9_-]{8,80}$/;

export function normalizeIdempotencyKey(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  return IDEMPOTENCY_KEY_RE.test(trimmed) ? trimmed : null;
}

function pruneMemory(now: number) {
  if (memoryStore.size <= MAX_KEYS) return;
  for (const [k, v] of memoryStore.entries()) {
    if (v.expiresAt <= now) memoryStore.delete(k);
  }
  if (memoryStore.size > MAX_KEYS) {
    let evicted = 0;
    for (const k of memoryStore.keys()) {
      memoryStore.delete(k);
      evicted += 1;
      if (evicted >= 500) break;
    }
  }
}

/**
 * Distributed-ready Idempotency Store backed by Upstash Redis REST when configured,
 * with automatic in-memory TTL fallback. Prevents duplicate orders on flaky networks
 * or double-click form submissions.
 */
export async function getIdempotentResponse<T>(
  namespace: string,
  key: string,
): Promise<T | null> {
  const fullKey = `arahin:idem:${namespace}:${key}`;
  const now = Date.now();
  const local = memoryStore.get(fullKey);
  if (local && local.expiresAt > now) {
    return local.payload as T;
  }
  if (local && local.expiresAt <= now) {
    memoryStore.delete(fullKey);
  }

  const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, "");
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!redisUrl || !redisToken) return null;

  try {
    const res = await fetch(`${redisUrl}/get/${encodeURIComponent(fullKey)}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${redisToken}` },
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { result?: string | null };
    if (!body?.result) return null;
    const parsed = JSON.parse(body.result) as T;
    memoryStore.set(fullKey, { payload: parsed, expiresAt: now + 60_000 });
    return parsed;
  } catch {
    return null;
  }
}

export async function setIdempotentResponse(
  namespace: string,
  key: string,
  payload: unknown,
  ttlSec = 900,
): Promise<void> {
  const fullKey = `arahin:idem:${namespace}:${key}`;
  const now = Date.now();
  pruneMemory(now);
  memoryStore.set(fullKey, { payload, expiresAt: now + ttlSec * 1000 });

  const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, "");
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!redisUrl || !redisToken) return;

  try {
    await fetch(`${redisUrl}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${redisToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([["SET", fullKey, JSON.stringify(payload), "EX", String(ttlSec)]]),
      signal: AbortSignal.timeout(1500),
    });
  } catch {
    // Fail-safe: local memory entry still protects this instance
  }
}

export function clearIdempotencyMemoryForTest() {
  memoryStore.clear();
}
