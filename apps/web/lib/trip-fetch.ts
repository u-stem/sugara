import type { TripResponse } from "@sugara/shared";
import type { QueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-keys";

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

/**
 * Redo a trip GET stopped by `interruptTripFetch`. The new GET can still lag
 * behind the mutation (#155), so `reapply` writes the confirmed row again on
 * top of the result; it must leave a row that is already up to date alone.
 */
export async function resumeTripFetch(
  queryClient: QueryClient,
  tripId: string,
  reapply?: (trip: TripResponse) => TripResponse | null,
): Promise<void> {
  const queryKey = queryKeys.trips.detail(tripId);
  await queryClient.refetchQueries({ queryKey, exact: true });
  if (!reapply) return;
  queryClient.setQueryData<TripResponse>(queryKey, (trip) => trip && (reapply(trip) ?? trip));
}
