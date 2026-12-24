import type { TripResponse } from "@sugara/shared";
import type { QueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-keys";
import { findCachedRow } from "@/lib/trip-cache";

/**
 * Stop an in-flight trip GET so a pre-mutation snapshot can't overwrite a
 * cache write. `exact` keeps the members / activity-log queries, whose keys
 * share the prefix, running.
 *
 * Returns whether a GET was stopped. It may have been carrying an unrelated
 * change (another member's edit, a batch operation), so the caller must hand
 * over to `resumeTripFetch` or another refetch once its mutation has settled.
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

/** A mutation result to keep on top of a trip GET that may lag behind it. */
type ConfirmedRow = {
  id: string;
  /** Must leave a row that is already up to date alone. */
  apply: (trip: TripResponse) => TripResponse | null;
};

/** Long enough for a read-after-write lag to pass before a GET is trusted. */
export const SETTLE_DELAY_MS = 2000;

/**
 * Redo a trip GET stopped by `interruptTripFetch`. The new GET can still lag
 * behind the mutation (#155), so the confirmed row is applied again on top of
 * the result.
 *
 * If that brings back a row the result didn't have, the result was either
 * lagging or newer than a delete by another member, and nothing in it tells
 * which. The row is shown for the time being and a later GET decides.
 */
export async function resumeTripFetch(
  queryClient: QueryClient,
  tripId: string,
  confirmed?: ConfirmedRow,
): Promise<void> {
  const queryKey = queryKeys.trips.detail(tripId);
  await queryClient.refetchQueries({ queryKey, exact: true });
  const fetched = queryClient.getQueryData<TripResponse>(queryKey);
  if (!confirmed || !fetched) return;
  const applied = confirmed.apply(fetched);
  if (!applied || applied === fetched) return;
  queryClient.setQueryData<TripResponse>(queryKey, applied);
  if (!findCachedRow(fetched, confirmed.id)) await refetchOnceSettled(queryClient, tripId);
}

/**
 * Refetch the trip and take the result as is, once the cache has gone
 * unchanged for `SETTLE_DELAY_MS`: a GET right after a local write could
 * revert that write. Starts over when another mutation cancels the GET, since
 * that mutation won't refetch on its own.
 */
async function refetchOnceSettled(queryClient: QueryClient, tripId: string): Promise<void> {
  const queryKey = queryKeys.trips.detail(tripId);
  let seen = queryClient.getQueryData<TripResponse>(queryKey);
  while (seen) {
    await new Promise((resolve) => setTimeout(resolve, SETTLE_DELAY_MS));
    const current = queryClient.getQueryData<TripResponse>(queryKey);
    if (current === seen && (await refetchLanded(queryClient, tripId))) return;
    seen = queryClient.getQueryData<TripResponse>(queryKey);
  }
}

/**
 * Refetch the trip; false only when the GET was cancelled. `cancelQueries`
 * resolves the refetch as if it had succeeded, so watch for the fetched data
 * itself. A failed GET (already retried) or one paused while offline (it
 * resumes on its own) is left to the query.
 */
async function refetchLanded(queryClient: QueryClient, tripId: string): Promise<boolean> {
  const queryKey = queryKeys.trips.detail(tripId);
  const query = queryClient.getQueryCache().find({ queryKey, exact: true });
  let landed = false;
  const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
    if (event.query !== query || event.type !== "updated") return;
    if (event.action.type === "success" && !event.action.manual) landed = true;
  });
  try {
    await queryClient.refetchQueries({ queryKey, exact: true }, { throwOnError: true });
    return landed || query?.state.fetchStatus === "paused";
  } catch {
    return true;
  } finally {
    unsubscribe();
  }
}
