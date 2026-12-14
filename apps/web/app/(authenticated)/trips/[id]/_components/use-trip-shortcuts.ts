"use client";

import type { TripResponse } from "@sugara/shared";
import { useTranslations } from "next-intl";
import { useMemo, useRef } from "react";
import { useHotkeys } from "react-hotkeys-hook";
import type { ShortcutGroup } from "@/components/shortcut-help-dialog";
import { isDialogOpen } from "@/lib/hotkeys";
import { useRegisterShortcuts, useShortcutHelp } from "@/lib/shortcut-help-context";
import type { RightPanelTab } from "./right-panel-tabs";
import { POLL_DAY_INDEX, type TripDetailState } from "./use-trip-detail-state";

function usePanelHotkey(
  keys: string,
  tab: RightPanelTab,
  enabled: boolean,
  setRightPanelTab: (tab: RightPanelTab) => void,
) {
  useHotkeys(
    keys,
    () => {
      if (!isDialogOpen()) setRightPanelTab(tab);
    },
    { enabled },
  );
}

/** Registers the trip detail keyboard shortcuts and their help entries. */
export function useTripShortcuts({
  trip,
  ui,
  isLg,
  canEdit,
  isGuest,
  online,
}: {
  trip: TripResponse | undefined;
  ui: TripDetailState;
  isLg: boolean;
  canEdit: boolean;
  isGuest: boolean;
  online: boolean;
}) {
  const tsc = useTranslations("shortcuts");
  const {
    currentDay,
    selectedDay,
    setSelectedDay,
    setSelectedPattern,
    setRightPanelTab,
    setAddScheduleOpen,
    setAddCandidateOpen,
    setAddSouvenirOpen,
    setEditOpen,
  } = ui;
  const prevDayRef = useRef(0);
  const gPressedRef = useRef(false);
  // Stable ref for canEdit to avoid re-registering hotkeys on every trip change
  const canEditRef = useRef(false);
  canEditRef.current = canEdit;

  const { open: openShortcutHelp } = useShortcutHelp();
  const tripShortcuts: ShortcutGroup[] = useMemo(
    () => [
      {
        group: tsc("navigation"),
        items: [
          { key: "1-9", description: tsc("switchToDay") },
          { key: "[", description: tsc("prevDay") },
          { key: "]", description: tsc("nextDay") },
          ...(trip?.poll ? [{ key: "p", description: tsc("pollTab") }] : []),
        ],
      },
      {
        group: tsc("pattern"),
        items: [
          { key: "{", description: tsc("prevPattern") },
          { key: "}", description: tsc("nextPattern") },
        ],
      },
      ...(canEdit
        ? [
            {
              group: tsc("actions"),
              items: [
                { key: "a", description: tsc("addSchedule") },
                { key: "c", description: tsc("addCandidate") },
                { key: "s", description: tsc("addSouvenir") },
                { key: "e", description: tsc("editTrip") },
              ],
            },
          ]
        : []),
      ...(isLg
        ? [
            {
              group: tsc("panel"),
              items: [
                { key: "g c", description: tsc("candidates") },
                { key: "g x", description: tsc("expenses") },
                { key: "g s", description: tsc("souvenirs") },
                { key: "g l", description: tsc("activityLog") },
                ...(!isGuest ? [{ key: "g b", description: tsc("bookmarks") }] : []),
                ...(trip?.mapsEnabled ? [{ key: "g m", description: tsc("map") }] : []),
              ],
            },
          ]
        : []),
    ],
    [trip?.poll, trip?.mapsEnabled, isLg, canEdit, isGuest, tsc],
  );
  useRegisterShortcuts(tripShortcuts);
  useHotkeys("?", () => openShortcutHelp(), { useKey: true, preventDefault: true });
  useHotkeys("1,2,3,4,5,6,7,8,9", (e) => {
    if (isDialogOpen()) return;
    const dayIndex = Number(e.key) - 1;
    if (trip && dayIndex < trip.days.length) {
      setSelectedDay(dayIndex);
    }
  });
  useHotkeys(
    "[",
    () => {
      if (isDialogOpen()) return;
      setSelectedDay((prev) => Math.max(0, prev - 1));
    },
    { useKey: true },
  );
  useHotkeys(
    "]",
    () => {
      if (isDialogOpen()) return;
      if (trip) {
        setSelectedDay((prev) => Math.min(trip.days.length - 1, prev + 1));
      }
    },
    { useKey: true },
  );
  useHotkeys(
    "{",
    () => {
      if (isDialogOpen()) return;
      if (!currentDay) return;
      const dayId = currentDay.id;
      setSelectedPattern((prev) => ({
        ...prev,
        [dayId]: Math.max(0, (prev[dayId] ?? 0) - 1),
      }));
    },
    { useKey: true },
  );
  useHotkeys(
    "}",
    () => {
      if (isDialogOpen()) return;
      if (!currentDay) return;
      const dayId = currentDay.id;
      const maxIndex = currentDay.patterns.length - 1;
      setSelectedPattern((prev) => ({
        ...prev,
        [dayId]: Math.min(maxIndex, (prev[dayId] ?? 0) + 1),
      }));
    },
    { useKey: true },
  );
  useHotkeys(
    "p",
    () => {
      if (isDialogOpen()) return;
      if (!trip?.poll) return;
      if (selectedDay === POLL_DAY_INDEX) {
        setSelectedDay(prevDayRef.current);
      } else {
        prevDayRef.current = selectedDay;
        setSelectedDay(POLL_DAY_INDEX);
      }
    },
    { preventDefault: true },
  );
  // Track "g" press to prevent sequence suffixes (c, h, etc.) from firing standalone handlers
  useHotkeys("g", () => {
    gPressedRef.current = true;
    setTimeout(() => {
      gPressedRef.current = false;
    }, 1000);
  });
  usePanelHotkey("g>c", "candidates", isLg, setRightPanelTab);
  usePanelHotkey("g>x", "expenses", isLg, setRightPanelTab);
  usePanelHotkey("g>l", "activity", isLg, setRightPanelTab);
  usePanelHotkey("g>s", "souvenirs", isLg, setRightPanelTab);
  usePanelHotkey("g>b", "bookmarks", isLg && !isGuest, setRightPanelTab);
  usePanelHotkey("g>m", "map", isLg && !!trip?.mapsEnabled, setRightPanelTab);
  useHotkeys(
    "a",
    () => {
      if (isDialogOpen()) return;
      if (canEditRef.current && online) setAddScheduleOpen(true);
    },
    { preventDefault: true },
  );
  useHotkeys(
    "c",
    () => {
      if (gPressedRef.current) return;
      if (isDialogOpen()) return;
      if (canEditRef.current && online) setAddCandidateOpen(true);
    },
    { preventDefault: true },
  );
  useHotkeys(
    "s",
    () => {
      if (gPressedRef.current) return;
      if (isDialogOpen()) return;
      if (canEditRef.current && online) {
        if (isLg) setRightPanelTab("souvenirs");
        setAddSouvenirOpen(true);
      }
    },
    { preventDefault: true },
  );
  useHotkeys(
    "e",
    () => {
      if (isDialogOpen()) return;
      if (canEditRef.current) setEditOpen(true);
    },
    { preventDefault: true },
  );
}
