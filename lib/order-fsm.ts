import type { TrackingStage } from "./vouchers";

export const TRACKING_STAGE_ORDER: readonly TrackingStage[] = [
  "queued",
  "drafting",
  "qa",
  "ready",
];

/**
 * Finite State Machine (FSM) guard for public tracking stage transitions:
 * - Allows staying on the same stage (updating estimate or progress note)
 * - Allows moving forward (queued -> drafting -> qa -> ready)
 * - Allows 1-step rollback if admin clicked too early (e.g. ready -> qa)
 * - Blocks accidental multi-step backwards resets (e.g. ready -> queued)
 */
export function canTransitionTrackingStage(
  from: TrackingStage | null | undefined,
  to: TrackingStage,
): boolean {
  if (!from) return true;
  const fromIdx = TRACKING_STAGE_ORDER.indexOf(from);
  const toIdx = TRACKING_STAGE_ORDER.indexOf(to);
  if (fromIdx === -1 || toIdx === -1) return false;
  if (toIdx >= fromIdx) return true;
  return fromIdx - toIdx === 1;
}

export class OrderBusyError extends Error {
  readonly status = 503;
  readonly code = "ORDER_BUSY";
  constructor(public readonly retryAfterSec = 3) {
    super("ORDER_BUSY");
    this.name = "OrderBusyError";
  }
}

/**
 * Lightweight Bulkhead / Load Shedder protecting live order endpoints.
 * Rejects excess concurrent requests fast with 503 + Retry-After before
 * Node memory or Postgres connection pool can collapse under traffic spikes.
 */
export function createOrderLoadShedder(maxInFlight = 150) {
  let inFlight = 0;

  return {
    acquire(): () => void {
      if (inFlight >= maxInFlight) {
        throw new OrderBusyError(3);
      }
      inFlight += 1;
      let released = false;
      return () => {
        if (!released) {
          released = true;
          inFlight = Math.max(0, inFlight - 1);
        }
      };
    },
    current(): number {
      return inFlight;
    },
    reset() {
      inFlight = 0;
    },
  };
}

export const liveOrderLoadShedder = createOrderLoadShedder(
  Math.max(10, Number(process.env.ORDER_MAX_INFLIGHT || 150) || 150),
);
