"use client";

import type { TripResponse } from "@sugara/shared";
import { useMemo } from "react";
import { getCrossDayEntries } from "@/lib/cross-day";
import { useDayMemo } from "@/lib/hooks/use-day-memo";
import { useDayWeather } from "@/lib/hooks/use-day-weather";
import { usePatternOperations } from "@/lib/hooks/use-pattern-operations";
import { useScheduleSelection } from "@/lib/hooks/use-schedule-selection";
import { useTripDragAndDrop } from "@/lib/hooks/use-trip-drag-and-drop";
import type { useTripMutationCallbacks } from "@/lib/hooks/use-trip-mutation-callbacks";

type Day = TripResponse["days"][number];
type MutationCallbacks = ReturnType<typeof useTripMutationCallbacks>;

/**
 * Editing operations scoped to the day / pattern on screen: drag and drop,
 * pattern management, day memo, weather and multi-selection.
 */
export function useTripScheduleOps({
  tripId,
  trip,
  currentDay,
  currentPattern,
  callbacks,
  onPatternDeleted,
  selectionCanEnter,
}: {
  tripId: string;
  trip: TripResponse | undefined;
  currentDay: Day | null;
  currentPattern: Day["patterns"][number] | null;
  callbacks: Pick<
    MutationCallbacks,
    | "onMutate"
    | "onSchedulesReordered"
    | "onCandidatesReordered"
    | "onCandidateAssigned"
    | "onScheduleUnassigned"
  >;
  onPatternDeleted: (dayId: string) => void;
  selectionCanEnter: boolean;
}) {
  const { onMutate } = callbacks;
  const currentDayId = currentDay?.id ?? null;
  const currentPatternId = currentPattern?.id ?? null;

  // Stable references to avoid infinite re-render when values are null
  const dndSchedules = useMemo(() => currentPattern?.schedules ?? [], [currentPattern?.schedules]);
  const dndCandidates = useMemo(() => trip?.candidates ?? [], [trip?.candidates]);
  const crossDayEntries = useMemo(
    () =>
      currentDay && trip
        ? getCrossDayEntries(trip.days, currentDay.dayNumber, currentPattern?.sortOrder)
        : undefined,
    [currentDay?.dayNumber, trip?.days, currentPattern?.sortOrder],
  );

  const allSchedules = useMemo(
    () =>
      trip?.days.flatMap((day, dayIndex) =>
        day.patterns.flatMap((p) => p.schedules.map((s) => ({ ...s, dayIndex }))),
      ) ?? [],
    [trip?.days],
  );

  const dnd = useTripDragAndDrop({
    tripId,
    currentDayId,
    currentPatternId,
    schedules: dndSchedules,
    candidates: dndCandidates,
    crossDayEntries,
    onDone: onMutate,
    onSchedulesReordered: callbacks.onSchedulesReordered,
    onCandidatesReordered: callbacks.onCandidatesReordered,
    onCandidateAssigned: callbacks.onCandidateAssigned,
    onScheduleUnassigned: callbacks.onScheduleUnassigned,
  });

  const patternOps = usePatternOperations({
    tripId,
    currentDayId,
    onDone: onMutate,
    onPatternDeleted,
  });

  const memo = useDayMemo({ tripId, currentDayId, onDone: onMutate });
  const weather = useDayWeather({ tripId, currentDayId, onDone: onMutate });

  const timelineScheduleIds = useMemo(
    () => new Set(currentPattern?.schedules.map((s) => s.id) ?? []),
    [currentPattern?.schedules],
  );
  const candidateIds = useMemo(
    () => new Set(dnd.localCandidates.map((c) => c.id)),
    [dnd.localCandidates],
  );

  const selection = useScheduleSelection({
    tripId,
    currentDayId,
    currentPatternId,
    timelineScheduleIds,
    candidateIds,
    onDone: onMutate,
  });
  const selectionValue = useMemo(
    () => ({ ...selection, canEnter: selectionCanEnter }),
    [selection, selectionCanEnter],
  );

  return {
    dnd,
    patternOps,
    memo,
    weather,
    selection,
    selectionValue,
    allSchedules,
    crossDayEntries,
  };
}
