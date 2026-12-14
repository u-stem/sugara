"use client";

import type { CurrencyCode, TripResponse } from "@sugara/shared";
import {
  canEdit as canEditRole,
  isOwner as isOwnerRole,
  MAX_SCHEDULES_PER_TRIP,
} from "@sugara/shared";
import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { BookmarkListPickerDialog } from "@/components/bookmark-list-picker-dialog";
import { ReactionOverlay } from "@/components/reaction-overlay";
import { LoadingBoundary } from "@/components/ui/loading-boundary";
import { useSession } from "@/lib/auth-client";
import { pageTitle } from "@/lib/constants";
import { isGuestUser } from "@/lib/guest";
import { SelectionProvider } from "@/lib/hooks/selection-context";
import { useIsLg } from "@/lib/hooks/use-is-lg";
import { useOnlineStatus } from "@/lib/hooks/use-online-status";
import { MapsProvider } from "./_components/maps-provider";
import { MobileTabPanels } from "./_components/mobile-tab-panels";
import { RightPanel } from "./_components/right-panel";
import { ScheduleTab, type ScheduleTabProps } from "./_components/schedule-tab";
import { TripDetailSkeleton } from "./_components/trip-detail-skeleton";
import {
  AddPatternDialog,
  BatchDeleteDialog,
  DeletePatternDialog,
  OverwritePatternDialog,
  RenamePatternDialog,
} from "./_components/trip-dialogs";
import { TripDndContext } from "./_components/trip-dnd-context";
import { TripFab } from "./_components/trip-fab";
import { TripHeader } from "./_components/trip-header";
import { useSaveToBookmark } from "./_components/use-save-to-bookmark";
import { useTripDetailQueries } from "./_components/use-trip-detail-queries";
import { useTripDetailState } from "./_components/use-trip-detail-state";
import { useTripRealtime } from "./_components/use-trip-realtime";
import { useTripScheduleOps } from "./_components/use-trip-schedule-ops";
import { useTripShortcuts } from "./_components/use-trip-shortcuts";

const EditTripDialog = dynamic(() =>
  import("@/components/edit-trip-dialog").then((mod) => mod.EditTripDialog),
);

export default function TripDetailPage() {
  const tm = useTranslations("messages");
  const params = useParams();
  const tripId = params.id as string;
  const online = useOnlineStatus();
  const isLg = useIsLg();
  const { data: session } = useSession();

  const { trip, pollId, pollData, queryError, isLoading, isPollLoading } =
    useTripDetailQueries(tripId);
  const ui = useTripDetailState(trip);
  const { currentDay, currentPattern, selectedDay, mobileTab, rightPanelTab } = ui;
  const canEdit = trip ? canEditRole(trip.role) : false;
  const isGuest = isGuestUser(session);
  useTripShortcuts({ trip, ui, isLg, canEdit, isGuest, online });

  const realtime = useTripRealtime({
    tripId,
    pollId,
    shareChannelKey: trip?.shareChannelKey,
    currentDayId: currentDay?.id ?? null,
    currentPatternId: currentPattern?.id ?? null,
    isPollSelected: ui.isPollSelected,
  });
  const { onMutate, onCacheWritten, otherPresence } = realtime;
  const bookmarkSave = useSaveToBookmark(tripId);

  useEffect(() => {
    if (trip) {
      document.title = pageTitle(trip.title);
    }
  }, [trip?.title]);

  const ops = useTripScheduleOps({
    tripId,
    trip,
    currentDay,
    currentPattern,
    callbacks: realtime,
    onPatternDeleted: (dayId) => ui.selectPattern(dayId, 0),
    selectionCanEnter: canEdit && online,
  });
  const { dnd, patternOps, selection } = ops;

  // Only re-run on navigation changes, not when selection ref changes
  useEffect(() => {
    selection.exit();
  }, [selectedDay, mobileTab, rightPanelTab]);

  const scheduleLimitReached = (trip?.scheduleCount ?? 0) >= MAX_SCHEDULES_PER_TRIP;
  const scheduleLimitMessage = tm("limitSchedules", { max: MAX_SCHEDULES_PER_TRIP });
  const onSaveToBookmark = canEdit && online ? bookmarkSave.saveToBookmark : undefined;

  function renderTrip(loadedTrip: TripResponse) {
    const hasDays = loadedTrip.days.length > 0;
    const disabled = !online || !canEdit;
    const candidateProps = {
      tripId,
      candidates: dnd.localCandidates,
      currentDayId: currentDay?.id ?? null,
      currentPatternId: currentPattern?.id ?? null,
      onRefresh: onMutate,
      onCacheWritten,
      disabled,
      scheduleLimitReached,
      scheduleLimitMessage,
      maxEndDayOffset: Math.max(0, loadedTrip.days.length - 1),
      onSaveToBookmark,
      currency: loadedTrip.currency,
    };
    const mapProps = {
      tripId,
      currentDaySchedules: currentPattern?.schedules ?? [],
      allSchedules: ops.allSchedules,
      online,
    };
    const scheduleTabProps: Omit<ScheduleTabProps, "variant"> = {
      isLg,
      trip: loadedTrip,
      tripId,
      selectedDay,
      onSelectDay: ui.setSelectedDay,
      currentDay,
      currentPattern,
      currentPatternIndex: ui.currentPatternIndex,
      onSelectPattern: ui.selectPattern,
      otherPresence,
      canEdit,
      online,
      onMutate,
      onCacheWritten,
      schedules: dnd.localSchedules,
      crossDayEntries: ops.crossDayEntries,
      overScheduleId: dnd.activeDragItem ? dnd.overScheduleId : null,
      overUpperHalf: dnd.overUpperHalf,
      onReorderSchedule: dnd.reorderSchedule,
      weather: ops.weather,
      memo: ops.memo,
      patternOps,
      addScheduleOpen: ui.addScheduleOpen,
      onAddScheduleOpenChange: ui.setAddScheduleOpen,
      addPollOptionOpen: ui.addPollOptionOpen,
      onAddPollOptionOpenChange: ui.setAddPollOptionOpen,
      scheduleLimitReached,
      scheduleLimitMessage,
      onSaveToBookmark,
    };

    return (
      <MapsProvider enabled={loadedTrip.mapsEnabled}>
        <SelectionProvider value={ops.selectionValue}>
          <div className="mt-4">
            <TripHeader
              trip={loadedTrip}
              tripId={tripId}
              otherPresence={otherPresence}
              isConnected={realtime.isConnected}
              online={online}
              canEdit={canEdit}
              onCacheWritten={onCacheWritten}
              onEditOpen={() => ui.setEditOpen(true)}
              onOpenBookmarks={isGuest ? undefined : () => ui.setMobileTab("bookmarks")}
              onOpenActivity={() => ui.setMobileTab("activity")}
              onOpenMap={loadedTrip.mapsEnabled ? () => ui.setMobileTab("map") : undefined}
              onReaction={realtime.sendReaction}
              cooldown={realtime.cooldown}
            />
            <EditTripDialog
              tripId={tripId}
              title={loadedTrip.title}
              destination={loadedTrip.destination}
              startDate={loadedTrip.startDate}
              endDate={loadedTrip.endDate}
              coverImageUrl={loadedTrip.coverImageUrl}
              coverImagePosition={loadedTrip.coverImagePosition}
              currency={(loadedTrip.currency ?? "JPY") as CurrencyCode}
              expenseCount={loadedTrip.expenseCount ?? 0}
              open={ui.editOpen}
              onOpenChange={ui.setEditOpen}
              onUpdate={onMutate}
            />
            <TripDndContext dnd={dnd}>
              <MobileTabPanels
                ui={ui}
                isLg={isLg}
                isLoading={isLoading}
                tripId={tripId}
                canEdit={canEdit}
                disabled={disabled}
                hasDays={hasDays}
                onMutate={onMutate}
                scheduleTabProps={scheduleTabProps}
                candidateProps={{ ...candidateProps, onReorderCandidate: dnd.reorderCandidate }}
                mapProps={mapProps}
              />

              {/* Desktop layout */}
              <div className="hidden lg:flex items-start gap-4">
                <ScheduleTab {...scheduleTabProps} variant="desktop" />
                <RightPanel
                  {...candidateProps}
                  {...mapProps}
                  rightPanelTab={rightPanelTab}
                  setRightPanelTab={ui.setRightPanelTab}
                  canEdit={canEdit}
                  addCandidateOpen={isLg ? ui.addCandidateOpen : false}
                  onAddCandidateOpenChange={ui.setAddCandidateOpen}
                  addSouvenirOpen={isLg ? ui.addSouvenirOpen : false}
                  onAddSouvenirOpenChange={ui.setAddSouvenirOpen}
                  overCandidateId={dnd.activeDragItem ? dnd.overCandidateId : null}
                  hasDays={hasDays}
                  mapsEnabled={loadedTrip.mapsEnabled}
                />
              </div>
            </TripDndContext>

            <TripFab
              mobileTab={mobileTab}
              isPollSelected={ui.isPollSelected}
              canEdit={canEdit}
              online={online}
              canAddPollOption={isOwnerRole(loadedTrip.role) && pollData?.status === "open"}
              scheduleLimitReached={scheduleLimitReached}
              scheduleLimitMessage={scheduleLimitMessage}
              onAddSchedule={() => ui.setAddScheduleOpen(true)}
              onAddPollOption={() => ui.setAddPollOptionOpen(true)}
              onAddCandidate={() => ui.setAddCandidateOpen(true)}
              onAddExpense={() => ui.setAddExpenseOpen(true)}
              onAddSouvenir={() => ui.setAddSouvenirOpen(true)}
            />

            <AddPatternDialog patternOps={patternOps} />
            <RenamePatternDialog patternOps={patternOps} />
            <BatchDeleteDialog selection={selection} />
            <DeletePatternDialog patternOps={patternOps} />
            <OverwritePatternDialog patternOps={patternOps} patterns={currentDay?.patterns ?? []} />
            <BookmarkListPickerDialog
              open={bookmarkSave.pickerOpen}
              onOpenChange={bookmarkSave.setPickerOpen}
              onSelect={bookmarkSave.onListSelected}
            />
          </div>
        </SelectionProvider>
      </MapsProvider>
    );
  }

  return (
    <LoadingBoundary
      isLoading={isLoading || (!!pollId && isPollLoading)}
      skeleton={<TripDetailSkeleton />}
    >
      {queryError ? (
        <p className="text-destructive">{tm("tripFetchFailed")}</p>
      ) : trip ? (
        renderTrip(trip)
      ) : null}
      <ReactionOverlay reactions={realtime.reactions} onAnimationEnd={realtime.removeReaction} />
    </LoadingBoundary>
  );
}
