import type { CandidateResponse, TripResponse } from "@sugara/shared";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryKeys } from "../query-keys";
import { addCandidate, removeCandidate } from "../trip-cache";
import { resumeTripFetch, SETTLE_DELAY_MS } from "../trip-fetch";

const TRIP_ID = "trip-1";
const KEY = queryKeys.trips.detail(TRIP_ID);

function candidate(id: string, sortOrder: number): CandidateResponse {
  return {
    id,
    name: id,
    category: "sightseeing",
    color: "blue",
    urls: [],
    sortOrder,
    updatedAt: "2026-06-13T00:00:00.000Z",
    likeCount: 0,
    hmmCount: 0,
    myReaction: null,
  } as CandidateResponse;
}

function trip(...ids: string[]): TripResponse {
  return {
    id: TRIP_ID,
    days: [],
    candidates: ids.map((id) => candidate(id, Number(id.slice(1)))),
    scheduleCount: ids.length,
  } as unknown as TripResponse;
}

const added = { id: "c2", apply: (t: TripResponse) => addCandidate(t, candidate("c2", 2)) };

describe("resumeTripFetch", () => {
  let queryClient: QueryClient;
  let unsubscribe: () => void;
  // One entry per GET, resolved by the test.
  let gets: ((trip: TripResponse) => void)[];

  const flush = () => vi.advanceTimersByTimeAsync(0);
  const settle = () => vi.advanceTimersByTimeAsync(SETTLE_DELAY_MS);
  const cached = () => {
    const data = queryClient.getQueryData<TripResponse>(KEY);
    return { ids: data?.candidates.map((c) => c.id), count: data?.scheduleCount };
  };
  const answer = async (index: number, ...ids: string[]) => {
    gets[index](trip(...ids));
    await flush();
  };

  beforeEach(() => {
    vi.useFakeTimers();
    gets = [];
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } },
    });
    queryClient.setQueryData(KEY, trip("c1", "c2"));
    unsubscribe = new QueryObserver<TripResponse>(queryClient, {
      queryKey: KEY,
      queryFn: () => new Promise((resolve) => gets.push(resolve)),
    }).subscribe(() => {});
  });
  afterEach(() => {
    unsubscribe();
    queryClient.clear();
    vi.useRealTimers();
  });

  it("drops a row deleted by another member during the resumed GET", async () => {
    void resumeTripFetch(queryClient, TRIP_ID, added);
    await answer(0, "c1");
    await settle();
    await answer(1, "c1");
    expect(cached()).toEqual({ ids: ["c1"], count: 1 });
  });

  it("drops a deleted row when a newer GET replaced the resumed one", async () => {
    void resumeTripFetch(queryClient, TRIP_ID, added);
    void queryClient.invalidateQueries({ queryKey: KEY, exact: true });
    await answer(1, "c1");
    await settle();
    await answer(2, "c1");
    expect(cached()).toEqual({ ids: ["c1"], count: 1 });
  });

  it("keeps the row visible while the resumed GET lags behind the create", async () => {
    void resumeTripFetch(queryClient, TRIP_ID, added);
    await answer(0, "c1");
    expect(cached()).toEqual({ ids: ["c1", "c2"], count: 2 });
    await settle();
    await answer(1, "c1", "c2");
    expect(cached()).toEqual({ ids: ["c1", "c2"], count: 2 });
    await settle();
    expect(gets).toHaveLength(2);
  });

  it("does not refetch again when the result has the row", async () => {
    void resumeTripFetch(queryClient, TRIP_ID, added);
    await answer(0, "c1", "c2", "c3");
    await settle();
    expect(gets).toHaveLength(1);
    expect(cached()).toEqual({ ids: ["c1", "c2", "c3"], count: 3 });
  });

  it("waits again after a local write before refetching", async () => {
    void resumeTripFetch(queryClient, TRIP_ID, added);
    await answer(0, "c1");
    await vi.advanceTimersByTimeAsync(SETTLE_DELAY_MS - 1);
    queryClient.setQueryData<TripResponse>(KEY, (t) => t && removeCandidate(t, "c1"));
    await vi.advanceTimersByTimeAsync(1);
    expect(gets).toHaveLength(1);
    await settle();
    expect(gets).toHaveLength(2);
  });

  it("refetches again when another mutation cancels the follow-up GET", async () => {
    void resumeTripFetch(queryClient, TRIP_ID, added);
    await answer(0, "c1");
    await settle();
    await queryClient.cancelQueries({ queryKey: KEY });
    queryClient.setQueryData<TripResponse>(KEY, (t) => t && { ...t, title: "edited" });
    await settle();
    await settle();
    expect(gets).toHaveLength(3);
    await answer(2, "c1");
    expect(cached()).toEqual({ ids: ["c1"], count: 1 });
    await settle();
    expect(gets).toHaveLength(3);
  });

  it("stops when the cache entry is gone", async () => {
    void resumeTripFetch(queryClient, TRIP_ID, added);
    await answer(0, "c1");
    queryClient.removeQueries({ queryKey: KEY, exact: true });
    await settle();
    expect(gets).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
