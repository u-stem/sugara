"use client";

import { useTranslations } from "next-intl";
import type { ComponentProps } from "react";
import { ActivityLog } from "@/components/activity-log";
import { SpSwipeTabs } from "@/components/sp-swipe-tabs";
import { BookmarkTab } from "./bookmark-tab";
import { CandidateTab } from "./candidate-tab";
import { ExpenseTab } from "./expense-tab";
import { MapTab } from "./map-tab";
import { ScheduleTab, type ScheduleTabProps } from "./schedule-tab";
import { SouvenirTab } from "./souvenir-tab";
import {
  MOBILE_SWIPE_TAB_IDS,
  type MobileContentTab,
  type TripDetailState,
} from "./use-trip-detail-state";

type MobileTabPanelsProps = {
  ui: Pick<
    TripDetailState,
    | "mobileTab"
    | "setMobileTab"
    | "addCandidateOpen"
    | "setAddCandidateOpen"
    | "addExpenseOpen"
    | "setAddExpenseOpen"
    | "addSouvenirOpen"
    | "setAddSouvenirOpen"
  >;
  // The desktop layout stays mounted next to this one; on lg it owns the add
  // dialogs, so the mobile tabs must keep theirs closed.
  isLg: boolean;
  isLoading: boolean;
  tripId: string;
  canEdit: boolean;
  disabled: boolean;
  hasDays: boolean;
  onMutate: () => Promise<void>;
  scheduleTabProps: Omit<ScheduleTabProps, "variant">;
  candidateProps: Omit<ComponentProps<typeof CandidateTab>, "addOpen" | "onAddOpenChange">;
  mapProps: ComponentProps<typeof MapTab>;
};

/** Mobile layout: swipeable main tabs plus the tabs opened from the header menu. */
export function MobileTabPanels({
  ui,
  isLg,
  isLoading,
  tripId,
  canEdit,
  disabled,
  hasDays,
  onMutate,
  scheduleTabProps,
  candidateProps,
  mapProps,
}: MobileTabPanelsProps) {
  const tsch = useTranslations("schedule");
  const { mobileTab } = ui;
  const tabs = MOBILE_SWIPE_TAB_IDS.map((id) => ({
    id,
    label: tsch(id),
    ...(id === "candidates" ? { badge: candidateProps.candidates.length } : {}),
  }));
  const isSwipableTab = MOBILE_SWIPE_TAB_IDS.some((id) => id === mobileTab);

  function renderTabContent(tabId: MobileContentTab) {
    switch (tabId) {
      case "schedule":
        return <ScheduleTab {...scheduleTabProps} variant="mobile" />;
      case "candidates":
        return (
          <CandidateTab
            {...candidateProps}
            addOpen={!isLg ? ui.addCandidateOpen : false}
            onAddOpenChange={!isLg ? ui.setAddCandidateOpen : undefined}
          />
        );
      case "expenses":
        return (
          <ExpenseTab
            tripId={tripId}
            canEdit={canEdit}
            hasDays={hasDays}
            addOpen={!isLg ? ui.addExpenseOpen : false}
            onAddOpenChange={ui.setAddExpenseOpen}
          />
        );
      case "bookmarks":
        return (
          <BookmarkTab
            tripId={tripId}
            disabled={disabled}
            hasDays={hasDays}
            onCandidateAdded={onMutate}
          />
        );
      case "souvenirs":
        return (
          <SouvenirTab
            tripId={tripId}
            hasDays={hasDays}
            addOpen={!isLg ? ui.addSouvenirOpen : false}
            onAddOpenChange={ui.setAddSouvenirOpen}
          />
        );
      case "activity":
        return <ActivityLog tripId={tripId} />;
      case "map":
        return <MapTab {...mapProps} />;
    }
  }

  return (
    <div className="lg:hidden" inert={isLg || undefined}>
      <SpSwipeTabs<MobileContentTab>
        tabs={tabs}
        activeTab={mobileTab}
        onTabChange={ui.setMobileTab}
        renderContent={renderTabContent}
        swipeEnabled={isSwipableTab && !isLoading}
        className="my-2"
      />
      {!isSwipableTab && <div className="pb-20">{renderTabContent(mobileTab)}</div>}
    </div>
  );
}
