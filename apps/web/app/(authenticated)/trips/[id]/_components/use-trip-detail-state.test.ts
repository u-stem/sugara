import type { TripResponse } from "@sugara/shared";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { POLL_DAY_INDEX, useTripDetailState } from "./use-trip-detail-state";

function makeDay(id: string, dayNumber: number): TripResponse["days"][number] {
  return {
    id,
    dayNumber,
    date: `2025-04-0${dayNumber}`,
    patterns: [
      { id: `${id}-p1`, label: "Default", isDefault: true, sortOrder: 0, schedules: [] },
      { id: `${id}-p2`, label: "Rainy", isDefault: false, sortOrder: 1, schedules: [] },
    ],
  };
}

function makeTrip(overrides: Partial<TripResponse> = {}): TripResponse {
  return {
    id: "trip1",
    title: "Test Trip",
    destination: "Tokyo",
    startDate: "2025-04-01",
    endDate: "2025-04-02",
    status: "planned",
    coverImageUrl: null,
    coverImagePosition: 50,
    shareChannelKey: null,
    currency: "JPY",
    role: "owner",
    days: [makeDay("d1", 1), makeDay("d2", 2)],
    candidates: [],
    scheduleCount: 0,
    expenseCount: 0,
    memberCount: 1,
    poll: null,
    mapsEnabled: false,
    ...overrides,
  };
}

describe("useTripDetailState", () => {
  afterEach(() => {
    cleanup();
  });

  it("has no current day or pattern until the trip is loaded", () => {
    const { result } = renderHook(() => useTripDetailState(undefined));
    expect(result.current.currentDay).toBeNull();
    expect(result.current.currentPattern).toBeNull();
  });

  it("starts on the first day and its first pattern", () => {
    const { result } = renderHook(() => useTripDetailState(makeTrip()));
    expect(result.current.currentDay?.id).toBe("d1");
    expect(result.current.currentPattern?.id).toBe("d1-p1");
    expect(result.current.isPollSelected).toBe(false);
  });

  it("remembers the selected pattern per day", () => {
    const { result } = renderHook(() => useTripDetailState(makeTrip()));
    act(() => result.current.selectPattern("d1", 1));
    expect(result.current.currentPattern?.id).toBe("d1-p2");

    act(() => result.current.setSelectedDay(1));
    expect(result.current.currentPattern?.id).toBe("d2-p1");

    act(() => result.current.setSelectedDay(0));
    expect(result.current.currentPatternIndex).toBe(1);
    expect(result.current.currentPattern?.id).toBe("d1-p2");
  });

  it("steps through the current day's patterns without leaving the list", () => {
    const { result } = renderHook(() => useTripDetailState(makeTrip()));
    act(() => result.current.stepPattern("prev"));
    expect(result.current.currentPatternIndex).toBe(0);

    act(() => result.current.stepPattern("next"));
    expect(result.current.currentPattern?.id).toBe("d1-p2");

    act(() => result.current.stepPattern("next"));
    expect(result.current.currentPatternIndex).toBe(1);

    act(() => result.current.setSelectedDay(1));
    expect(result.current.currentPatternIndex).toBe(0);

    act(() => result.current.stepPattern("prev"));
    act(() => result.current.setSelectedDay(0));
    expect(result.current.currentPatternIndex).toBe(1);
  });

  it("ignores pattern steps while no day is showing", () => {
    const { result } = renderHook(() => useTripDetailState(makeTrip({ days: [] })));
    act(() => result.current.stepPattern("next"));
    expect(result.current.currentPatternIndex).toBe(0);
    expect(result.current.currentPattern).toBeNull();
  });

  it("opens the poll by default for a trip that is still scheduling", () => {
    const trip = makeTrip({
      status: "scheduling",
      days: [],
      poll: { id: "poll-1" } as TripResponse["poll"],
    });
    const { result } = renderHook(() => useTripDetailState(trip));
    expect(result.current.selectedDay).toBe(POLL_DAY_INDEX);
    expect(result.current.isPollSelected).toBe(true);
    expect(result.current.currentDay).toBeNull();
  });
});
