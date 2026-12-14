export type BackoffOptions = {
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  shouldRetry?: (error: unknown, attempt: number) => boolean;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
};

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Exponential Backoff with Full Jitter (AWS Architecture best practice).
 * Randomizes retry spacing between [0, min(maxDelayMs, baseDelayMs * 2^attempt)]
 * to prevent Thundering Herd storms against external webhooks and payment gateways.
 */
export async function withExponentialBackoff<T>(
  fn: (attempt: number) => Promise<T>,
  {
    maxAttempts = 3,
    baseDelayMs = 200,
    maxDelayMs = 2500,
    shouldRetry = () => true,
    sleep = defaultSleep,
    random = Math.random,
  }: BackoffOptions = {},
): Promise<T> {
  const safeAttempts = Math.max(1, Math.min(6, maxAttempts));
  let lastError: unknown;

  for (let attempt = 1; attempt <= safeAttempts; attempt += 1) {
    try {
      return await fn(attempt);
    } catch (error) {
      lastError = error;
      if (attempt >= safeAttempts || !shouldRetry(error, attempt)) {
        throw error;
      }
      const cap = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1));
      const jitterMs = Math.max(15, Math.round(random() * cap));
      await sleep(jitterMs);
    }
  }

  throw lastError;
}
