"use client";

import type { CrossDayEntry, ScheduleResponse, TripResponse } from "@sugara/shared";
import { isOwner as isOwnerRole } from "@sugara/shared";
import { useTranslations } from "next-intl";
import { useRef } from "react";
import { DayTimeline } from "@/components/day-timeline";
import { DayWeatherEditor } from "@/components/day-weather-editor";
import { ScrollToTop } from "@/components/scroll-to-top";
import type { useDayMemo } from "@/lib/hooks/use-day-memo";
import type { useDayWeather } from "@/lib/hooks/use-day-weather";
import type { usePatternOperations } from "@/lib/hooks/use-pattern-operations";
import type { PresenceUser } from "@/lib/hooks/use-trip-sync";
import { cn } from "@/lib/utils";
import { DayMemoEditor } from "./day-memo-editor";
import { DayTabs } from "./day-tabs";
import { PatternTabs } from "./pattern-tabs";
import { PollTab } from "./poll-tab";
import { POLL_DAY_INDEX } from "./use-trip-detail-state";

type Day = TripResponse["days"][number];

export type ScheduleTabProps = {
  // "desktop" is the scrollable left panel of the lg layout, "mobile" the swipe tab
  variant: "mobile" | "desktop";
  // Both variants are mounted at once; only the one matching the viewport may
  // own the add-schedule dialog, or it would open twice.
  isLg: boolean;
  trip: TripResponse;
  tripId: string;
  selectedDay: number;
  onSelectDay: (day: number) => void;
  currentDay: Day | null;
  currentPattern: Day["patterns"][number] | null;
  currentPatternIndex: number;
  onSelectPattern: (dayId: string, index: number) => void;
  otherPresence: PresenceUser[];
  canEdit: boolean;
  online: boolean;
  onMutate: () => Promise<void>;
  onCacheWritten: () => void;
  schedules: ScheduleResponse[];
  crossDayEntries: CrossDayEntry[] | undefined;
  overScheduleId: string | null;
  overUpperHalf: boolean;
  onReorderSchedule: (id: string, direction: "up" | "down") => void;
  weather: ReturnType<typeof useDayWeather>;
  memo: ReturnType<typeof useDayMemo>;
  patternOps: ReturnType<typeof usePatternOperations>;
  addScheduleOpen: boolean;
  onAddScheduleOpenChange: (open: boolean) => void;
  addPollOptionOpen: boolean;
  onAddPollOptionOpenChange: (open: boolean) => void;
  scheduleLimitReached: boolean;
  scheduleLimitMessage: string;
  onSaveToBookmark: ((scheduleIds: string[]) => void) | undefined;
};

export function ScheduleTab({
  variant,
  isLg,
  trip,
  tripId,
  selectedDay,
  onSelectDay,
  currentDay,
  currentPattern,
  currentPatternIndex,
  onSelectPattern,
  otherPresence,
  canEdit,
  online,
  onMutate,
  onCacheWritten,
  schedules,
  crossDayEntries,
  overScheduleId,
  overUpperHalf,
  onReorderSchedule,
  weather,
  memo,
  patternOps,
  addScheduleOpen,
  onAddScheduleOpenChange,
  addPollOptionOpen,
  onAddPollOptionOpenChange,
  scheduleLimitReached,
  scheduleLimitMessage,
  onSaveToBookmark,
}: ScheduleTabProps) {
  const tm = useTranslations("messages");
  const timelinePanelRef = useRef<HTMLDivElement>(null);
  const isDesktop = variant === "desktop";
  const ownsAddDialog = isDesktop === isLg;
  const scrollClasses = "min-h-0 overflow-y-auto overscroll-contain";

  return (
    <div
      className={cn(
        "flex min-w-0 flex-col rounded-lg border bg-card",
        isDesktop && "max-h-[calc(100vh-8rem)] sm:max-h-[calc(100vh-12rem)] flex-[3]",
      )}
    >
      <DayTabs
        days={trip.days}
        selectedDay={selectedDay}
        onSelectDay={onSelectDay}
        otherPresence={otherPresence}
        hasPoll={!!trip.poll}
      />
      {selectedDay === POLL_DAY_INDEX && trip.poll ? (
        <div className={isDesktop ? scrollClasses : undefined}>
          <PollTab
            pollId={trip.poll.id}
            isOwner={isOwnerRole(trip.role)}
            canEdit={canEdit}
            onMutate={onMutate}
            onConfirmed={() => onSelectDay(0)}
            addOptionOpen={addPollOptionOpen}
            onAddOptionOpenChange={onAddPollOptionOpenChange}
          />
        </div>
      ) : currentDay && currentPattern ? (
        <div
          ref={isDesktop ? timelinePanelRef : undefined}
          id={`${isDesktop ? "" : "mobile-"}day-panel-${currentDay.id}`}
          role="tabpanel"
          className={cn(isDesktop && scrollClasses, "p-4")}
        >
          <DayWeatherEditor
            weatherHook={weather}
            currentDayId={currentDay.id}
            currentWeatherType={currentDay.weatherType}
            currentWeatherTypeSecondary={currentDay.weatherTypeSecondary}
            currentTempHigh={currentDay.tempHigh}
            currentTempLow={currentDay.tempLow}
            canEdit={canEdit}
            online={online}
          />
          <DayMemoEditor
            memo={memo}
            currentDayId={currentDay.id}
            currentDayMemo={currentDay.memo}
            canEdit={canEdit}
            online={online}
          />
          <DayTimeline
            key={currentPattern.id}
            tripId={tripId}
            dayId={currentDay.id}
            patternId={currentPattern.id}
            date={currentDay.date}
            schedules={schedules}
            onRefresh={onMutate}
            onScheduleAdded={onCacheWritten}
            disabled={!online || !canEdit}
            addScheduleOpen={ownsAddDialog ? addScheduleOpen : false}
            onAddScheduleOpenChange={ownsAddDialog ? onAddScheduleOpenChange : undefined}
            maxEndDayOffset={Math.max(1, trip.days.length - 1 - selectedDay)}
            totalDays={trip.days.length}
            crossDayEntries={crossDayEntries}
            overScheduleId={overScheduleId}
            overUpperHalf={overUpperHalf}
            scheduleLimitReached={scheduleLimitReached}
            scheduleLimitMessage={scheduleLimitMessage}
            onSaveToBookmark={onSaveToBookmark}
            onReorderSchedule={onReorderSchedule}
            mapsEnabled={trip.mapsEnabled}
            currency={trip.currency}
            headerContent={
              <PatternTabs
                patterns={currentDay.patterns}
                currentDayId={currentDay.id}
                currentPatternIndex={currentPatternIndex}
                canEdit={canEdit}
                online={online}
                patternOps={patternOps}
                onSelectPattern={onSelectPattern}
              />
            }
          />
          {isDesktop && <ScrollToTop containerRef={timelinePanelRef} />}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <p className="text-lg font-medium">{tm("schedulingStatusTitle")}</p>
          <p className="mt-1 text-sm text-muted-foreground">{tm("schedulingStatusDescription")}</p>
        </div>
      )}
    </div>
  );
}
