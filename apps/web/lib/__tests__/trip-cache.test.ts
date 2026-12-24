import type {
  CandidateResponse,
  DayPatternResponse,
  DayResponse,
  ScheduleResponse,
  TripResponse,
} from "@sugara/shared";
import { describe, expect, it } from "vitest";
import {
  addCandidate,
  addScheduleToPattern,
  assignCandidateToPattern,
  confirmCandidateAssigned,
  moveCandidateToSchedule,
  moveScheduleToCandidate,
  removeCandidate,
  removeScheduleFromPattern,
  reorderCandidates,
  reorderSchedulesInPattern,
  revertCandidateAssign,
  setCandidateReaction,
  toCandidateResponse,
  toScheduleResponse,
  unassignScheduleFromPattern,
  updateCandidate,
  updateScheduleInPattern,
} from "../trip-cache";

function makeSchedule(overrides: Partial<ScheduleResponse> = {}): ScheduleResponse {
  return {
    id: "s1",
    name: "Schedule 1",
    category: "sightseeing",
    color: "blue",
    urls: [],
    sortOrder: 0,
    updatedAt: "2025-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeCandidate(overrides: Partial<CandidateResponse> = {}): CandidateResponse {
  return {
    ...makeSchedule({ id: "c1", name: "Candidate 1" }),
    likeCount: 0,
    hmmCount: 0,
    myReaction: null,
    ...overrides,
  };
}

function makePattern(overrides: Partial<DayPatternResponse> = {}): DayPatternResponse {
  return {
    id: "p1",
    label: "Default",
    isDefault: true,
    sortOrder: 0,
    schedules: [],
    ...overrides,
  };
}

function makeDay(overrides: Partial<DayResponse> = {}): DayResponse {
  return {
    id: "d1",
    dayNumber: 1,
    date: "2025-04-01",
    patterns: [makePattern()],
    ...overrides,
  };
}

function makeTrip(overrides: Partial<TripResponse> = {}): TripResponse {
  return {
    id: "trip1",
    title: "Test Trip",
    destination: "Tokyo",
    startDate: "2025-04-01",
    endDate: "2025-04-03",
    status: "planned",
    coverImageUrl: null,
    coverImagePosition: 50,
    shareChannelKey: null,
    currency: "JPY",
    role: "owner",
    days: [makeDay()],
    candidates: [],
    scheduleCount: 0,
    expenseCount: 0,
    memberCount: 1,
    poll: null,
    mapsEnabled: false,
    ...overrides,
  };
}

// --- toScheduleResponse ---

describe("toScheduleResponse", () => {
  it("extracts ScheduleResponse fields from a DB row", () => {
    const raw = {
      id: "s1",
      name: "Test",
      category: "sightseeing" as const,
      color: "blue" as const,
      address: "Tokyo",
      startTime: "09:00",
      endTime: "10:00",
      sortOrder: 1,
      memo: "note",
      urls: ["https://example.com"],
      departurePlace: null,
      arrivalPlace: null,
      transportMethod: null,
      endDayOffset: null,
      updatedAt: "2025-01-01T00:00:00Z",
      // Extra DB fields that should be stripped
      tripId: "trip1",
      dayPatternId: "p1",
      createdAt: "2025-01-01T00:00:00Z",
    };

    const result = toScheduleResponse(raw);

    expect(result).toEqual({
      id: "s1",
      name: "Test",
      category: "sightseeing",
      color: "blue",
      address: "Tokyo",
      startTime: "09:00",
      endTime: "10:00",
      sortOrder: 1,
      memo: "note",
      urls: ["https://example.com"],
      departurePlace: null,
      arrivalPlace: null,
      transportMethod: null,
      endDayOffset: null,
      updatedAt: "2025-01-01T00:00:00Z",
    });
    expect(result).not.toHaveProperty("tripId");
    expect(result).not.toHaveProperty("dayPatternId");
  });
});

// --- toCandidateResponse ---

describe("toCandidateResponse", () => {
  it("creates CandidateResponse with zero counts and null reaction", () => {
    const raw = {
      id: "c1",
      name: "Candidate",
      category: "food" as const,
      color: "red" as const,
      sortOrder: 0,
      urls: [],
      updatedAt: "2025-01-01T00:00:00Z",
    };

    const result = toCandidateResponse(raw);

    expect(result.likeCount).toBe(0);
    expect(result.hmmCount).toBe(0);
    expect(result.myReaction).toBeNull();
    expect(result.id).toBe("c1");
  });
});

// --- addScheduleToPattern ---

describe("addScheduleToPattern", () => {
  it("adds a schedule to the specified pattern and increments scheduleCount", () => {
    const schedule = makeSchedule();
    const trip = makeTrip({ scheduleCount: 2 });

    const result = addScheduleToPattern(trip, "d1", "p1", schedule);

    expect(result.days[0].patterns[0].schedules).toEqual([schedule]);
    expect(result.scheduleCount).toBe(3);
  });

  it("returns unchanged trip if day not found", () => {
    const trip = makeTrip();
    const result = addScheduleToPattern(trip, "nonexistent", "p1", makeSchedule());

    expect(result).toBe(trip);
  });

  it("returns unchanged trip if pattern not found", () => {
    const trip = makeTrip();
    const result = addScheduleToPattern(trip, "d1", "nonexistent", makeSchedule());

    expect(result).toBe(trip);
  });
});

// --- updateScheduleInPattern ---

describe("updateScheduleInPattern", () => {
  it("replaces the matching schedule in the pattern", () => {
    const original = makeSchedule({ name: "Old" });
    const updated = makeSchedule({ name: "New" });
    const trip = makeTrip({
      days: [makeDay({ patterns: [makePattern({ schedules: [original] })] })],
    });

    const result = updateScheduleInPattern(trip, "d1", "p1", "s1", updated);

    expect(result.days[0].patterns[0].schedules[0].name).toBe("New");
  });

  it("does not change scheduleCount", () => {
    const original = makeSchedule();
    const trip = makeTrip({
      scheduleCount: 5,
      days: [makeDay({ patterns: [makePattern({ schedules: [original] })] })],
    });

    const result = updateScheduleInPattern(trip, "d1", "p1", "s1", makeSchedule({ name: "X" }));

    expect(result.scheduleCount).toBe(5);
  });
});

// --- removeScheduleFromPattern ---

describe("removeScheduleFromPattern", () => {
  it("removes the schedule and decrements scheduleCount", () => {
    const schedule = makeSchedule();
    const trip = makeTrip({
      scheduleCount: 3,
      days: [makeDay({ patterns: [makePattern({ schedules: [schedule] })] })],
    });

    const result = removeScheduleFromPattern(trip, "d1", "p1", "s1");

    expect(result.days[0].patterns[0].schedules).toEqual([]);
    expect(result.scheduleCount).toBe(2);
  });

  it("returns unchanged trip if schedule not found", () => {
    const trip = makeTrip({
      days: [makeDay({ patterns: [makePattern({ schedules: [makeSchedule()] })] })],
    });

    const result = removeScheduleFromPattern(trip, "d1", "p1", "nonexistent");

    expect(result).toBe(trip);
  });
});

// --- addCandidate ---

describe("addCandidate", () => {
  it("appends candidate and increments scheduleCount", () => {
    const candidate = makeCandidate();
    const trip = makeTrip({ scheduleCount: 1 });

    const result = addCandidate(trip, candidate);

    expect(result.candidates).toEqual([candidate]);
    expect(result.scheduleCount).toBe(2);
  });

  it("places the candidate by its sortOrder", () => {
    const trip = makeTrip({ candidates: [makeCandidate({ id: "c1", sortOrder: 5 })] });

    const result = addCandidate(trip, makeCandidate({ id: "c2", sortOrder: 4 }));

    expect(result.candidates.map((c) => c.id)).toEqual(["c2", "c1"]);
  });

  // A refetch triggered by another member can deliver the new row, possibly
  // already changed since, before the POST response is handled.
  it.each([
    {
      place: "candidates",
      trip: makeTrip({ candidates: [makeCandidate({ id: "c1", name: "Newer", likeCount: 2 })] }),
    },
    {
      place: "a pattern",
      trip: makeTrip({
        days: [makeDay({ patterns: [makePattern({ schedules: [makeSchedule({ id: "c1" })] })] })],
      }),
    },
  ])("leaves the trip unchanged when the row is already in $place", ({ trip }) => {
    expect(addCandidate(trip, makeCandidate({ id: "c1" }))).toBe(trip);
  });
});

// --- updateCandidate ---

describe("updateCandidate", () => {
  it("replaces the matching candidate while preserving reaction data", () => {
    const existing = makeCandidate({ likeCount: 5, hmmCount: 2, myReaction: "like" });
    const updated = makeCandidate({ name: "Updated Name", likeCount: 0, hmmCount: 0 });
    const trip = makeTrip({ candidates: [existing] });

    const result = updateCandidate(trip, "c1", updated);

    expect(result.candidates[0].name).toBe("Updated Name");
    expect(result.candidates[0].likeCount).toBe(5);
    expect(result.candidates[0].hmmCount).toBe(2);
    expect(result.candidates[0].myReaction).toBe("like");
  });
});

// --- removeCandidate ---

describe("removeCandidate", () => {
  it("removes the candidate and decrements scheduleCount", () => {
    const candidate = makeCandidate();
    const trip = makeTrip({ scheduleCount: 2, candidates: [candidate] });

    const result = removeCandidate(trip, "c1");

    expect(result.candidates).toEqual([]);
    expect(result.scheduleCount).toBe(1);
  });

  it("returns unchanged trip if candidate not found", () => {
    const trip = makeTrip({ candidates: [makeCandidate()] });

    const result = removeCandidate(trip, "nonexistent");

    expect(result).toBe(trip);
  });
});

describe("setCandidateReaction", () => {
  it("writes the server counts and the user's reaction onto the candidate", () => {
    const trip = makeTrip({
      candidates: [makeCandidate({ id: "c1", likeCount: 0, hmmCount: 0, myReaction: null })],
    });

    const result = setCandidateReaction(trip, "c1", "like", { likeCount: 5, hmmCount: 2 });

    expect(result.candidates[0]).toMatchObject({
      myReaction: "like",
      likeCount: 5,
      hmmCount: 2,
    });
  });

  it("clears the reaction while still applying the server counts", () => {
    const trip = makeTrip({
      candidates: [makeCandidate({ id: "c1", likeCount: 3, hmmCount: 1, myReaction: "like" })],
    });

    const result = setCandidateReaction(trip, "c1", null, { likeCount: 2, hmmCount: 1 });

    expect(result.candidates[0]).toMatchObject({
      myReaction: null,
      likeCount: 2,
      hmmCount: 1,
    });
  });

  it("leaves other candidates untouched", () => {
    const trip = makeTrip({
      candidates: [
        makeCandidate({ id: "c1", likeCount: 0 }),
        makeCandidate({ id: "c2", likeCount: 9, myReaction: "hmm" }),
      ],
    });

    const result = setCandidateReaction(trip, "c1", "like", { likeCount: 1, hmmCount: 0 });

    expect(result.candidates[1]).toMatchObject({ likeCount: 9, myReaction: "hmm" });
  });
});

// --- moveScheduleToCandidate ---

describe("moveScheduleToCandidate", () => {
  it("moves schedule from pattern to candidates", () => {
    const schedule = makeSchedule({ id: "s1", name: "Move me" });
    const trip = makeTrip({
      scheduleCount: 3,
      days: [makeDay({ patterns: [makePattern({ schedules: [schedule] })] })],
      candidates: [],
    });

    const result = moveScheduleToCandidate(trip, "d1", "p1", "s1");

    expect(result.days[0].patterns[0].schedules).toEqual([]);
    expect(result.candidates).toHaveLength(1);
    expect(result.candidates[0].id).toBe("s1");
    expect(result.candidates[0].likeCount).toBe(0);
    expect(result.candidates[0].hmmCount).toBe(0);
    expect(result.candidates[0].myReaction).toBeNull();
    expect(result.scheduleCount).toBe(3);
  });

  it("uses serverData for sortOrder/updatedAt when provided", () => {
    const schedule = makeSchedule({ id: "s1", sortOrder: 0, updatedAt: "old" });
    const serverData = makeSchedule({ id: "s1", sortOrder: 99, updatedAt: "new" });
    const trip = makeTrip({
      days: [makeDay({ patterns: [makePattern({ schedules: [schedule] })] })],
    });

    const result = moveScheduleToCandidate(trip, "d1", "p1", "s1", serverData);

    expect(result.candidates[0].sortOrder).toBe(99);
    expect(result.candidates[0].updatedAt).toBe("new");
  });
});

// --- moveCandidateToSchedule ---

describe("moveCandidateToSchedule", () => {
  it("moves candidate from candidates to a pattern", () => {
    const candidate = makeCandidate({ id: "c1", name: "Assign me" });
    const trip = makeTrip({
      scheduleCount: 2,
      days: [makeDay({ patterns: [makePattern({ schedules: [] })] })],
      candidates: [candidate],
    });

    const result = moveCandidateToSchedule(trip, "c1", "d1", "p1");

    expect(result.candidates).toEqual([]);
    expect(result.days[0].patterns[0].schedules).toHaveLength(1);
    expect(result.days[0].patterns[0].schedules[0].id).toBe("c1");
    expect(result.days[0].patterns[0].schedules[0]).not.toHaveProperty("likeCount");
    expect(result.scheduleCount).toBe(2);
  });

  it("numbers the moved row after the pattern's last schedule without serverData", () => {
    const trip = makeTrip({
      days: [makeDay({ patterns: [makePattern({ schedules: [makeSchedule({ sortOrder: 3 })] })] })],
      candidates: [makeCandidate({ id: "c1", sortOrder: 0 })],
    });

    const result = moveCandidateToSchedule(trip, "c1", "d1", "p1");

    expect(result.days[0].patterns[0].schedules[1]).toMatchObject({ id: "c1", sortOrder: 4 });
  });

  it("uses serverData for sortOrder/updatedAt when provided", () => {
    const candidate = makeCandidate({ id: "c1", sortOrder: 0, updatedAt: "old" });
    const serverData = makeSchedule({ id: "c1", sortOrder: 42, updatedAt: "new" });
    const trip = makeTrip({
      days: [makeDay({ patterns: [makePattern({ schedules: [] })] })],
      candidates: [candidate],
    });

    const result = moveCandidateToSchedule(trip, "c1", "d1", "p1", serverData);

    expect(result.days[0].patterns[0].schedules[0].sortOrder).toBe(42);
    expect(result.days[0].patterns[0].schedules[0].updatedAt).toBe("new");
  });
});

describe("revertCandidateAssign", () => {
  const candidate = makeCandidate({ id: "c1", sortOrder: 1, likeCount: 2 });
  const later = makeCandidate({ id: "c2", sortOrder: 2 });
  const trip = makeTrip({ candidates: [candidate, later] });

  it("undoes the optimistic move", () => {
    const moved = moveCandidateToSchedule(trip, "c1", "d1", "p1");

    expect(revertCandidateAssign(moved, candidate)).toEqual(trip);
  });

  it("leaves a row the server has since changed", () => {
    const assigned = makeTrip({
      days: [
        makeDay({
          patterns: [makePattern({ schedules: [makeSchedule({ id: "c1", updatedAt: "new" })] })],
        }),
      ],
    });

    expect(revertCandidateAssign(assigned, candidate)).toBe(assigned);
  });

  it("leaves the trip unchanged when the row is no longer in a pattern", () => {
    expect(revertCandidateAssign(trip, candidate)).toBe(trip);
  });
});

describe("confirmCandidateAssigned", () => {
  const row = makeSchedule({ id: "c1", name: "Server", sortOrder: 1, updatedAt: "new" });
  const others = [
    makeSchedule({ id: "s1", sortOrder: 0 }),
    makeSchedule({ id: "s2", sortOrder: 2 }),
  ];

  function tripWith(candidates: CandidateResponse[], schedules: ScheduleResponse[]) {
    return makeTrip({
      scheduleCount: 3,
      candidates,
      days: [makeDay({ patterns: [makePattern({ schedules })] })],
    });
  }

  it.each([
    { state: "optimistically moved", trip: tripWith([], [...others, makeSchedule({ id: "c1" })]) },
    { state: "still a candidate", trip: tripWith([makeCandidate({ id: "c1" })], others) },
  ])("writes the server row in sortOrder position when $state", ({ trip }) => {
    const result = confirmCandidateAssigned(trip, "p1", row);

    expect(result?.candidates).toEqual([]);
    expect(result?.days[0].patterns[0].schedules).toEqual([others[0], row, others[1]]);
    expect(result?.scheduleCount).toBe(3);
  });

  it("leaves the trip unchanged when the cached row is as new as the response", () => {
    const moved = { ...row, sortOrder: 9 };
    const trip = tripWith([], [...others, moved]);

    expect(confirmCandidateAssigned(trip, "p1", row)).toBe(trip);
  });

  it("returns null when the target pattern is not cached", () => {
    expect(
      confirmCandidateAssigned(tripWith([makeCandidate({ id: "c1" })], others), "gone", row),
    ).toBeNull();
  });

  it("returns null when the row is no longer cached", () => {
    expect(confirmCandidateAssigned(tripWith([], others), "p1", row)).toBeNull();
  });
});

describe("assignCandidateToPattern", () => {
  it("inserts the candidate as a schedule at the drop index, not the end", () => {
    const candidate = makeCandidate({ id: "c1", name: "Assign me" });
    const trip = makeTrip({
      days: [
        makeDay({
          patterns: [
            makePattern({
              schedules: [
                makeSchedule({ id: "s1", sortOrder: 0 }),
                makeSchedule({ id: "s2", sortOrder: 1 }),
              ],
            }),
          ],
        }),
      ],
      candidates: [candidate],
    });

    // scheduleIds places the candidate between s1 and s2 (its drop position).
    const result = assignCandidateToPattern(trip, "c1", "d1", "p1", ["s1", "c1", "s2"]);

    expect(result.candidates).toEqual([]);
    expect(result.days[0].patterns[0].schedules.map((s) => [s.id, s.sortOrder])).toEqual([
      ["s1", 0],
      ["c1", 1],
      ["s2", 2],
    ]);
  });

  it("applies the anchor update to the assigned candidate", () => {
    const candidate = makeCandidate({ id: "c1" });
    const trip = makeTrip({
      days: [makeDay({ patterns: [makePattern({ schedules: [makeSchedule({ id: "s1" })] })] })],
      candidates: [candidate],
    });

    const result = assignCandidateToPattern(
      trip,
      "c1",
      "d1",
      "p1",
      ["c1", "s1"],
      [{ scheduleId: "c1", anchor: "before", anchorSourceId: "hotel-1" }],
    );

    const assigned = result.days[0].patterns[0].schedules.find((s) => s.id === "c1");
    expect(assigned).toMatchObject({
      crossDayAnchor: "before",
      crossDayAnchorSourceId: "hotel-1",
    });
  });
});

describe("unassignScheduleFromPattern", () => {
  it("removes the schedule from the pattern and inserts it into candidates at the drop index", () => {
    const schedule = makeSchedule({ id: "s1", name: "Unassign me" });
    const existingCandidate = makeCandidate({ id: "c1" });
    const trip = makeTrip({
      days: [makeDay({ patterns: [makePattern({ schedules: [schedule] })] })],
      candidates: [existingCandidate],
    });

    // candidateIds places the unassigned schedule before the existing candidate.
    const result = unassignScheduleFromPattern(trip, "d1", "p1", "s1", ["s1", "c1"]);

    expect(result.days[0].patterns[0].schedules).toEqual([]);
    expect(result.candidates.map((c) => [c.id, c.sortOrder])).toEqual([
      ["s1", 0],
      ["c1", 1],
    ]);
  });

  it("appends the schedule to the end of candidates when candidateIds is omitted", () => {
    const schedule = makeSchedule({ id: "s1", name: "Unassign me" });
    const existingCandidate = makeCandidate({ id: "c1" });
    const trip = makeTrip({
      days: [makeDay({ patterns: [makePattern({ schedules: [schedule] })] })],
      candidates: [existingCandidate],
    });

    const result = unassignScheduleFromPattern(trip, "d1", "p1", "s1");

    expect(result.candidates.map((c) => c.id)).toEqual(["c1", "s1"]);
  });

  it("passes serverData through to the resulting candidate", () => {
    const schedule = makeSchedule({ id: "s1", sortOrder: 0, updatedAt: "old" });
    const serverData = makeSchedule({ id: "s1", sortOrder: 5, updatedAt: "new" });
    const trip = makeTrip({
      days: [makeDay({ patterns: [makePattern({ schedules: [schedule] })] })],
      candidates: [],
    });

    const result = unassignScheduleFromPattern(trip, "d1", "p1", "s1", undefined, serverData);

    expect(result.candidates[0].sortOrder).toBe(5);
    expect(result.candidates[0].updatedAt).toBe("new");
  });
});

describe("reorderSchedulesInPattern", () => {
  function tripWithSchedules(schedules: ScheduleResponse[]): TripResponse {
    return makeTrip({ days: [makeDay({ patterns: [makePattern({ schedules })] })] });
  }

  it("reorders schedules to the given id order with sortOrder rewritten", () => {
    const trip = tripWithSchedules([
      makeSchedule({ id: "s1", sortOrder: 0 }),
      makeSchedule({ id: "s2", sortOrder: 1 }),
      makeSchedule({ id: "s3", sortOrder: 2 }),
    ]);

    const result = reorderSchedulesInPattern(trip, "d1", "p1", ["s1", "s3", "s2"]);

    expect(result.days[0].patterns[0].schedules.map((s) => [s.id, s.sortOrder])).toEqual([
      ["s1", 0],
      ["s3", 1],
      ["s2", 2],
    ]);
  });

  it("applies an anchor update to the targeted schedule", () => {
    const trip = tripWithSchedules([makeSchedule({ id: "s1" })]);

    const result = reorderSchedulesInPattern(
      trip,
      "d1",
      "p1",
      ["s1"],
      [{ scheduleId: "s1", anchor: "after", anchorSourceId: "hotel-1" }],
    );

    expect(result.days[0].patterns[0].schedules[0]).toMatchObject({
      crossDayAnchor: "after",
      crossDayAnchorSourceId: "hotel-1",
    });
  });

  it("clears the anchor when the update carries nulls", () => {
    const trip = tripWithSchedules([
      makeSchedule({ id: "s1", crossDayAnchor: "after", crossDayAnchorSourceId: "hotel-1" }),
    ]);

    const result = reorderSchedulesInPattern(
      trip,
      "d1",
      "p1",
      ["s1"],
      [{ scheduleId: "s1", anchor: null, anchorSourceId: null }],
    );

    expect(result.days[0].patterns[0].schedules[0]).toMatchObject({
      crossDayAnchor: null,
      crossDayAnchorSourceId: null,
    });
  });

  it("keeps schedules missing from scheduleIds, ordered by their existing sortOrder", () => {
    // A concurrent add from another client may have put a schedule in the
    // cache that the reordering client didn't know about; it must survive.
    const trip = tripWithSchedules([
      makeSchedule({ id: "s1", sortOrder: 0 }),
      makeSchedule({ id: "unknown", sortOrder: 1 }),
      makeSchedule({ id: "s2", sortOrder: 2 }),
    ]);

    const result = reorderSchedulesInPattern(trip, "d1", "p1", ["s2", "s1"]);

    expect(result.days[0].patterns[0].schedules.map((s) => s.id)).toEqual(["s2", "s1", "unknown"]);
  });

  it("returns the trip unchanged when the pattern is not found", () => {
    const trip = tripWithSchedules([makeSchedule({ id: "s1" })]);

    const result = reorderSchedulesInPattern(trip, "d1", "missing", ["s1"]);

    expect(result).toBe(trip);
  });

  it("does not touch schedules in other patterns", () => {
    const otherPattern = makePattern({
      id: "p2",
      schedules: [makeSchedule({ id: "x1", sortOrder: 9 })],
    });
    const trip = makeTrip({
      days: [
        makeDay({
          patterns: [makePattern({ schedules: [makeSchedule({ id: "s1" })] }), otherPattern],
        }),
      ],
    });

    const result = reorderSchedulesInPattern(trip, "d1", "p1", ["s1"]);

    expect(result.days[0].patterns[1].schedules[0].sortOrder).toBe(9);
  });
});

describe("reorderCandidates", () => {
  it("reorders candidates to the given id order with sortOrder rewritten", () => {
    const trip = makeTrip({
      candidates: [
        makeCandidate({ id: "c1", sortOrder: 0 }),
        makeCandidate({ id: "c2", sortOrder: 1 }),
      ],
    });

    const result = reorderCandidates(trip, ["c2", "c1"]);

    expect(result.candidates.map((c) => [c.id, c.sortOrder])).toEqual([
      ["c2", 0],
      ["c1", 1],
    ]);
  });

  it("preserves reaction fields on reordered candidates", () => {
    const trip = makeTrip({
      candidates: [makeCandidate({ id: "c1", likeCount: 3, myReaction: "like" })],
    });

    const result = reorderCandidates(trip, ["c1"]);

    expect(result.candidates[0]).toMatchObject({ likeCount: 3, myReaction: "like" });
  });

  it("keeps candidates missing from scheduleIds", () => {
    const trip = makeTrip({
      candidates: [
        makeCandidate({ id: "c1", sortOrder: 0 }),
        makeCandidate({ id: "unknown", sortOrder: 1 }),
      ],
    });

    const result = reorderCandidates(trip, ["c1"]);

    expect(result.candidates.map((c) => c.id)).toEqual(["c1", "unknown"]);
  });
});
