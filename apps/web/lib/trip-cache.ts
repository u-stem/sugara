import type { CandidateResponse, ScheduleResponse, TripResponse } from "@sugara/shared";
import type { QueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-keys";

// Compile-time check: ensures SCHEDULE_FIELDS covers all keys of ScheduleResponse.
// Adding a field to ScheduleResponse without updating this record causes a type error.
const _fieldCheck: Record<keyof ScheduleResponse, true> = {
  id: true,
  name: true,
  category: true,
  address: true,
  startTime: true,
  endTime: true,
  sortOrder: true,
  memo: true,
  urls: true,
  departurePlace: true,
  arrivalPlace: true,
  transportMethod: true,
  cost: true,
  color: true,
  endDayOffset: true,
  crossDayAnchor: true,
  crossDayAnchorSourceId: true,
  latitude: true,
  longitude: true,
  placeId: true,
  updatedAt: true,
};

const SCHEDULE_FIELDS = Object.keys(_fieldCheck) as (keyof ScheduleResponse)[];

/** Extract ScheduleResponse fields from a raw DB row. */
export function toScheduleResponse(raw: Record<string, unknown>): ScheduleResponse {
  const result: Record<string, unknown> = {};
  for (const key of SCHEDULE_FIELDS) {
    if (key in raw) {
      result[key] = raw[key];
    }
  }
  return result as ScheduleResponse;
}

/** Convert a raw DB row to CandidateResponse with zero reaction counts. */
export function toCandidateResponse(raw: Record<string, unknown>): CandidateResponse {
  return {
    ...toScheduleResponse(raw),
    likeCount: 0,
    hmmCount: 0,
    myReaction: null,
  };
}

// --- Schedule operations (day > pattern > schedules) ---

export function addScheduleToPattern(
  trip: TripResponse,
  dayId: string,
  patternId: string,
  schedule: ScheduleResponse,
): TripResponse {
  const dayIndex = trip.days.findIndex((d) => d.id === dayId);
  if (dayIndex === -1) return trip;

  const patternIndex = trip.days[dayIndex].patterns.findIndex((p) => p.id === patternId);
  if (patternIndex === -1) return trip;

  return {
    ...trip,
    scheduleCount: trip.scheduleCount + 1,
    days: trip.days.map((day, di) =>
      di !== dayIndex
        ? day
        : {
            ...day,
            patterns: day.patterns.map((pattern, pi) =>
              pi !== patternIndex
                ? pattern
                : { ...pattern, schedules: [...pattern.schedules, schedule] },
            ),
          },
    ),
  };
}

export function updateScheduleInPattern(
  trip: TripResponse,
  dayId: string,
  patternId: string,
  scheduleId: string,
  updated: ScheduleResponse,
): TripResponse {
  return {
    ...trip,
    days: trip.days.map((day) =>
      day.id !== dayId
        ? day
        : {
            ...day,
            patterns: day.patterns.map((pattern) =>
              pattern.id !== patternId
                ? pattern
                : {
                    ...pattern,
                    schedules: pattern.schedules.map((s) => (s.id === scheduleId ? updated : s)),
                  },
            ),
          },
    ),
  };
}

export function removeScheduleFromPattern(
  trip: TripResponse,
  dayId: string,
  patternId: string,
  scheduleId: string,
): TripResponse {
  const day = trip.days.find((d) => d.id === dayId);
  if (!day) return trip;
  const pattern = day.patterns.find((p) => p.id === patternId);
  if (!pattern) return trip;
  if (!pattern.schedules.some((s) => s.id === scheduleId)) return trip;

  return {
    ...trip,
    scheduleCount: trip.scheduleCount - 1,
    days: trip.days.map((d) =>
      d.id !== dayId
        ? d
        : {
            ...d,
            patterns: d.patterns.map((p) =>
              p.id !== patternId
                ? p
                : { ...p, schedules: p.schedules.filter((s) => s.id !== scheduleId) },
            ),
          },
    ),
  };
}

export type ScheduleAnchorUpdate = {
  scheduleId: string;
  anchor: "before" | "after" | null;
  anchorSourceId: string | null;
};

/**
 * Apply a confirmed reorder (PATCH .../schedules/reorder) to the cached trip.
 *
 * Mirrors the server: schedules listed in `scheduleIds` get sortOrder = list
 * index and `anchors` entries overwrite the targeted schedules' anchor
 * fields; the pattern is then sorted by sortOrder like the trip GET. Cached
 * schedules missing from `scheduleIds` (e.g. added concurrently by another
 * member) keep their sortOrder and survive in that ordering.
 *
 * Written into the cache directly (instead of refetching) because a GET
 * right after the mutation can return a stale read (#123); the reorder
 * endpoint touches only sortOrder/anchor — not updatedAt — so the cached
 * rows stay consistent for optimistic-concurrency checks.
 */
export function reorderSchedulesInPattern(
  trip: TripResponse,
  dayId: string,
  patternId: string,
  scheduleIds: string[],
  anchors?: ScheduleAnchorUpdate[],
): TripResponse {
  const day = trip.days.find((d) => d.id === dayId);
  if (!day) return trip;
  const pattern = day.patterns.find((p) => p.id === patternId);
  if (!pattern) return trip;

  const indexById = new Map(scheduleIds.map((id, i) => [id, i]));
  const anchorById = new Map((anchors ?? []).map((a) => [a.scheduleId, a]));

  const reordered = pattern.schedules.map((s) => {
    const index = indexById.get(s.id);
    const anchor = anchorById.get(s.id);
    if (index === undefined && anchor === undefined) return s;
    return {
      ...s,
      sortOrder: index ?? s.sortOrder,
      ...(anchor
        ? { crossDayAnchor: anchor.anchor, crossDayAnchorSourceId: anchor.anchorSourceId }
        : {}),
    };
  });
  reordered.sort((a, b) => a.sortOrder - b.sortOrder);

  return {
    ...trip,
    days: trip.days.map((d) =>
      d.id !== dayId
        ? d
        : {
            ...d,
            patterns: d.patterns.map((p) =>
              p.id !== patternId ? p : { ...p, schedules: reordered },
            ),
          },
    ),
  };
}

/** Apply a confirmed candidates reorder to the cached trip (see reorderSchedulesInPattern). */
export function reorderCandidates(trip: TripResponse, scheduleIds: string[]): TripResponse {
  const indexById = new Map(scheduleIds.map((id, i) => [id, i]));
  const reordered = trip.candidates.map((c) => {
    const index = indexById.get(c.id);
    return index === undefined ? c : { ...c, sortOrder: index };
  });
  reordered.sort((a, b) => a.sortOrder - b.sortOrder);
  return { ...trip, candidates: reordered };
}

/**
 * Stop an in-flight trip GET so a pre-mutation snapshot can't overwrite a
 * cache write. `exact` keeps the members / activity-log queries, whose keys
 * share the prefix, running.
 *
 * Returns whether a GET was stopped. It may have been carrying an unrelated
 * change (another member's edit, a batch operation), so the caller must
 * refetch once its mutation has settled.
 */
export async function interruptTripFetch(
  queryClient: QueryClient,
  tripId: string,
): Promise<boolean> {
  const queryKey = queryKeys.trips.detail(tripId);
  const status = queryClient.getQueryState(queryKey)?.fetchStatus;
  await queryClient.cancelQueries({ queryKey, exact: true });
  return status !== undefined && status !== "idle";
}

/** Find a row wherever it currently sits: the candidates or any pattern. */
function findCachedRow(trip: TripResponse, id: string): ScheduleResponse | undefined {
  const scheduled = trip.days.flatMap((d) => d.patterns).flatMap((p) => p.schedules);
  return [...trip.candidates, ...scheduled].find((s) => s.id === id);
}

// --- Candidate operations (trip.candidates) ---

/**
 * Apply a confirmed candidate create to the cached trip, ordered by sortOrder
 * like the trip GET. A refetch triggered by another member can deliver the row
 * before the create response is handled, possibly already edited or assigned to
 * a day. A cached row is never older than the create, so it is left alone.
 */
export function addCandidate(trip: TripResponse, candidate: CandidateResponse): TripResponse {
  if (findCachedRow(trip, candidate.id)) return trip;
  return {
    ...trip,
    scheduleCount: trip.scheduleCount + 1,
    candidates: [...trip.candidates, candidate].sort((a, b) => a.sortOrder - b.sortOrder),
  };
}

export function updateCandidate(
  trip: TripResponse,
  scheduleId: string,
  updated: CandidateResponse,
): TripResponse {
  return {
    ...trip,
    candidates: trip.candidates.map((c) =>
      c.id === scheduleId
        ? { ...updated, likeCount: c.likeCount, hmmCount: c.hmmCount, myReaction: c.myReaction }
        : c,
    ),
  };
}

/**
 * Apply a confirmed reaction change to a cached candidate. `counts` are the
 * server's authoritative like/hmm totals (other users may have reacted
 * concurrently); `myReaction` is the current user's own state. Written
 * directly into the cache so the optimistic delta is reconciled without a
 * refetch that could clobber it with a stale read (#155).
 */
export function setCandidateReaction(
  trip: TripResponse,
  candidateId: string,
  myReaction: "like" | "hmm" | null,
  counts: { likeCount: number; hmmCount: number },
): TripResponse {
  return {
    ...trip,
    candidates: trip.candidates.map((c) =>
      c.id === candidateId
        ? { ...c, myReaction, likeCount: counts.likeCount, hmmCount: counts.hmmCount }
        : c,
    ),
  };
}

export function removeCandidate(trip: TripResponse, scheduleId: string): TripResponse {
  if (!trip.candidates.some((c) => c.id === scheduleId)) return trip;

  return {
    ...trip,
    scheduleCount: trip.scheduleCount - 1,
    candidates: trip.candidates.filter((c) => c.id !== scheduleId),
  };
}

// --- Move operations (scheduleCount unchanged) ---

/**
 * Move a schedule from a pattern to candidates.
 * Uses `serverData` (from API response) for sortOrder/updatedAt if provided,
 * otherwise falls back to the cached schedule data.
 */
export function moveScheduleToCandidate(
  trip: TripResponse,
  dayId: string,
  patternId: string,
  scheduleId: string,
  serverData?: ScheduleResponse,
): TripResponse {
  const day = trip.days.find((d) => d.id === dayId);
  if (!day) return trip;
  const pattern = day.patterns.find((p) => p.id === patternId);
  if (!pattern) return trip;
  const schedule = pattern.schedules.find((s) => s.id === scheduleId);
  if (!schedule) return trip;

  const base = serverData ?? schedule;
  const candidate: CandidateResponse = {
    ...base,
    likeCount: 0,
    hmmCount: 0,
    myReaction: null,
  };

  return {
    ...trip,
    days: trip.days.map((d) =>
      d.id !== dayId
        ? d
        : {
            ...d,
            patterns: d.patterns.map((p) =>
              p.id !== patternId
                ? p
                : { ...p, schedules: p.schedules.filter((s) => s.id !== scheduleId) },
            ),
          },
    ),
    candidates: [...trip.candidates, candidate],
  };
}

/**
 * Move a candidate to a pattern as a schedule.
 * Uses `serverData` (from API response) for sortOrder/updatedAt if provided,
 * otherwise falls back to the cached candidate data, numbered after the
 * pattern's last schedule as the server does. Keeping the candidate's own
 * sortOrder would make it jump when a concurrent assign re-sorts the pattern.
 */
export function moveCandidateToSchedule(
  trip: TripResponse,
  candidateId: string,
  dayId: string,
  patternId: string,
  serverData?: ScheduleResponse,
): TripResponse {
  const candidate = trip.candidates.find((c) => c.id === candidateId);
  if (!candidate) return trip;

  const target = trip.days.find((d) => d.id === dayId)?.patterns.find((p) => p.id === patternId);
  const schedule: ScheduleResponse =
    serverData ??
    (() => {
      const { likeCount: _, hmmCount: __, myReaction: ___, ...rest } = candidate;
      const lastOrder = Math.max(-1, ...(target?.schedules ?? []).map((s) => s.sortOrder));
      return { ...rest, sortOrder: lastOrder + 1 };
    })();

  return {
    ...trip,
    candidates: trip.candidates.filter((c) => c.id !== candidateId),
    days: trip.days.map((d) =>
      d.id !== dayId
        ? d
        : {
            ...d,
            patterns: d.patterns.map((p) =>
              p.id !== patternId ? p : { ...p, schedules: [...p.schedules, schedule] },
            ),
          },
    ),
  };
}

/**
 * Undo a failed optimistic assign: put `candidate` (the row as it was before
 * the move) back into candidates and leave the rest of the trip as is. The
 * optimistic row keeps the candidate's updatedAt, so a row that differs was
 * delivered by a refetch and already reflects the server.
 */
export function revertCandidateAssign(
  trip: TripResponse,
  candidate: CandidateResponse,
): TripResponse {
  if (trip.candidates.some((c) => c.id === candidate.id)) return trip;
  if (findCachedRow(trip, candidate.id)?.updatedAt !== candidate.updatedAt) return trip;

  return {
    ...trip,
    candidates: [...trip.candidates, candidate].sort((a, b) => a.sortOrder - b.sortOrder),
    days: trip.days.map((d) => ({
      ...d,
      patterns: d.patterns.map((p) => ({
        ...p,
        schedules: p.schedules.filter((s) => s.id !== candidate.id),
      })),
    })),
  };
}

/**
 * Write the server-confirmed row of a candidate assign (POST .../assign) into
 * the cached trip, ordered by sortOrder like the trip GET. The row may already
 * sit in the pattern (optimistic move) or be back in candidates (a refetch
 * landed during the round-trip); both converge on the same result. A cached
 * row at least as new as the response already reflects the assign and possibly
 * later changes, so it is left alone.
 *
 * Returns null when the cache no longer holds the row or the target pattern:
 * the trip changed underneath us, so the caller must refetch.
 */
export function confirmCandidateAssigned(
  trip: TripResponse,
  patternId: string,
  schedule: ScheduleResponse,
): TripResponse | null {
  const patterns = trip.days.flatMap((d) => d.patterns);
  const isTarget = (s: { id: string }) => s.id === schedule.id;
  const cached = findCachedRow(trip, schedule.id);
  if (!cached || !patterns.some((p) => p.id === patternId)) return null;
  if (cached.updatedAt >= schedule.updatedAt) return trip;

  return {
    ...trip,
    candidates: trip.candidates.filter((c) => !isTarget(c)),
    days: trip.days.map((d) => ({
      ...d,
      patterns: d.patterns.map((p) => {
        const rest = p.schedules.filter((s) => !isTarget(s));
        if (p.id === patternId) {
          const schedules = [...rest, schedule].sort((a, b) => a.sortOrder - b.sortOrder);
          return { ...p, schedules };
        }
        return rest.length === p.schedules.length ? p : { ...p, schedules: rest };
      }),
    })),
  };
}

/**
 * Apply a confirmed candidate→pattern assign (POST .../assign + PATCH
 * .../reorder) to the cached trip in one step: move the candidate into the
 * pattern as a schedule, then reorder the pattern by the confirmed order.
 *
 * Written into the cache directly instead of refetching: an immediate GET
 * after the assign/reorder PATCHes can return a stale read that places the
 * just-assigned schedule at the end (assign's nextOrder), visually reverting
 * the drop position (#166). Composes the already-tested `moveCandidateToSchedule`
 * and `reorderSchedulesInPattern`; `scheduleIds` must include `candidateId` at
 * its intended insert index. Note `serverData.sortOrder` (assign's nextOrder
 * = end of list) is discarded: `reorderSchedulesInPattern` rewrites every
 * sortOrder from the `scheduleIds` index, so the final order is correct.
 */
export function assignCandidateToPattern(
  trip: TripResponse,
  candidateId: string,
  dayId: string,
  patternId: string,
  scheduleIds: string[],
  anchors?: ScheduleAnchorUpdate[],
  serverData?: ScheduleResponse,
): TripResponse {
  const moved = moveCandidateToSchedule(trip, candidateId, dayId, patternId, serverData);
  return reorderSchedulesInPattern(moved, dayId, patternId, scheduleIds, anchors);
}

/**
 * Apply a confirmed schedule→candidates unassign (POST .../unassign, plus an
 * optional PATCH /candidates/reorder) to the cached trip in one step.
 * `candidateIds` (when the drop targeted a specific candidate) must include
 * `scheduleId` at its intended insert index; omitted (empty-zone drop) the
 * candidate stays appended at the end — matching the server's nextOrder.
 * serverData.sortOrder is discarded when candidateIds is given (reorderCandidates
 * rewrites every sortOrder from the index), mirroring assignCandidateToPattern.
 */
export function unassignScheduleFromPattern(
  trip: TripResponse,
  dayId: string,
  patternId: string,
  scheduleId: string,
  candidateIds?: string[],
  serverData?: ScheduleResponse,
): TripResponse {
  const moved = moveScheduleToCandidate(trip, dayId, patternId, scheduleId, serverData);
  return candidateIds ? reorderCandidates(moved, candidateIds) : moved;
}
