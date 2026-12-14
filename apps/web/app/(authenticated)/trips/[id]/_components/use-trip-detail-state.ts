"use client";

import type { TripResponse } from "@sugara/shared";
import { useCallback, useEffect, useState } from "react";
import type { RightPanelTab } from "./right-panel-tabs";

export type MobileContentTab =
  | "schedule"
  | "candidates"
  | "expenses"
  | "bookmarks"
  | "activity"
  | "souvenirs"
  | "map";

export const MOBILE_SWIPE_TAB_IDS = ["schedule", "candidates", "expenses", "souvenirs"] as const;

// selectedDay value that stands for the poll tab instead of a day index
export const POLL_DAY_INDEX = -1;

/**
 * UI state of the trip detail page that is shared across tabs: which
 * day / pattern / tab is showing and which add / edit dialog is open.
 * State that belongs to a single tab stays inside that tab's component.
 */
export function useTripDetailState(trip: TripResponse | undefined) {
  const [editOpen, setEditOpen] = useState(false);
  const [addScheduleOpen, setAddScheduleOpen] = useState(false);
  const [addCandidateOpen, setAddCandidateOpen] = useState(false);
  const [addExpenseOpen, setAddExpenseOpen] = useState(false);
  const [addSouvenirOpen, setAddSouvenirOpen] = useState(false);
  const [addPollOptionOpen, setAddPollOptionOpen] = useState(false);
  const [selectedDay, setSelectedDay] = useState(0);
  const [selectedPattern, setSelectedPattern] = useState<Record<string, number>>({});
  const [mobileTab, setMobileTab] = useState<MobileContentTab>("schedule");
  const [rightPanelTab, setRightPanelTab] = useState<RightPanelTab>("candidates");

  const currentDay = trip?.days[selectedDay] ?? null;
  const currentPatternIndex = currentDay ? (selectedPattern[currentDay.id] ?? 0) : 0;
  const currentPattern = currentDay?.patterns[currentPatternIndex] ?? null;

  const selectPattern = useCallback((dayId: string, index: number) => {
    setSelectedPattern((prev) => ({ ...prev, [dayId]: index }));
  }, []);

  // Moves the current day's pattern one step, staying inside its pattern list
  const stepPattern = useCallback(
    (direction: "prev" | "next") => {
      if (!currentDay) return;
      const dayId = currentDay.id;
      const maxIndex = currentDay.patterns.length - 1;
      setSelectedPattern((prev) => {
        const index = prev[dayId] ?? 0;
        return {
          ...prev,
          [dayId]: direction === "prev" ? Math.max(0, index - 1) : Math.min(maxIndex, index + 1),
        };
      });
    },
    [currentDay],
  );

  // Show poll tab by default for scheduling trips
  useEffect(() => {
    if (trip?.status === "scheduling" && trip.poll) {
      setSelectedDay(POLL_DAY_INDEX);
    }
  }, [trip?.status, trip?.poll?.id]);

  return {
    editOpen,
    setEditOpen,
    addScheduleOpen,
    setAddScheduleOpen,
    addCandidateOpen,
    setAddCandidateOpen,
    addExpenseOpen,
    setAddExpenseOpen,
    addSouvenirOpen,
    setAddSouvenirOpen,
    addPollOptionOpen,
    setAddPollOptionOpen,
    selectedDay,
    setSelectedDay,
    isPollSelected: selectedDay === POLL_DAY_INDEX,
    selectPattern,
    stepPattern,
    mobileTab,
    setMobileTab,
    rightPanelTab,
    setRightPanelTab,
    currentDay,
    currentPatternIndex,
    currentPattern,
  };
}

export type TripDetailState = ReturnType<typeof useTripDetailState>;
