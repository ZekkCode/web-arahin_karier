export type CircuitState = "closed" | "open" | "half_open";

export type CircuitSnapshot = {
  name: string;
  state: CircuitState;
  failures: number;
  openedAt: number | null;
};

export class CircuitOpenError extends Error {
  constructor(public readonly circuitName: string) {
    super(`CIRCUIT_OPEN:${circuitName}`);
    this.name = "CircuitOpenError";
  }
}

export interface CircuitBreaker {
  canExecute(now?: number): boolean;
  recordSuccess(): void;
  recordFailure(now?: number): void;
  snapshot(now?: number): CircuitSnapshot;
  execute<T>(fn: () => Promise<T>): Promise<T>;
  reset(): void;
}

/**
 * Lightweight startup-grade Circuit Breaker (closed -> open -> half_open).
 * Prevents cascading 9s timeouts when an upstream dependency (Google Apps Script,
 * AI Gateway, or external webhook) is degraded or rate-limited.
 */
export function createCircuitBreaker({
  name,
  failureThreshold = 5,
  cooldownMs = 30_000,
}: {
  name: string;
  failureThreshold?: number;
  cooldownMs?: number;
}): CircuitBreaker {
  let state: CircuitState = "closed";
  let failures = 0;
  let openedAt: number | null = null;

  function resolveState(now = Date.now()): CircuitState {
    if (state === "open" && openedAt !== null && now - openedAt >= cooldownMs) {
      state = "half_open";
    }
    return state;
  }

  return {
    canExecute(now = Date.now()): boolean {
      const current = resolveState(now);
      return current !== "open";
    },
    recordSuccess() {
      state = "closed";
      failures = 0;
      openedAt = null;
    },
    recordFailure(now = Date.now()) {
      failures += 1;
      if (state === "half_open" || failures >= failureThreshold) {
        state = "open";
        openedAt = now;
      }
    },
    snapshot(now = Date.now()): CircuitSnapshot {
      return {
        name,
        state: resolveState(now),
        failures,
        openedAt,
      };
    },
    async execute<T>(fn: () => Promise<T>): Promise<T> {
      if (!this.canExecute()) {
        throw new CircuitOpenError(name);
      }
      try {
        const result = await fn();
        this.recordSuccess();
        return result;
      } catch (err) {
        this.recordFailure();
        throw err;
      }
    },
    reset() {
      state = "closed";
      failures = 0;
      openedAt = null;
    },
  };
}

export const googleAppsScriptBreaker = createCircuitBreaker({
  name: "google_apps_script",
  failureThreshold: 5,
  cooldownMs: 30_000,
});

export const aiGatewayBreaker = createCircuitBreaker({
  name: "ai_gateway",
  failureThreshold: 4,
  cooldownMs: 25_000,
});
