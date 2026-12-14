"use client";

import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Fab } from "@/components/fab";
import type { MobileContentTab } from "./use-trip-detail-state";

type TripFabProps = {
  mobileTab: MobileContentTab;
  isPollSelected: boolean;
  canEdit: boolean;
  online: boolean;
  canAddPollOption: boolean;
  scheduleLimitReached: boolean;
  scheduleLimitMessage: string;
  onAddSchedule: () => void;
  onAddPollOption: () => void;
  onAddCandidate: () => void;
  onAddExpense: () => void;
  onAddSouvenir: () => void;
};

/** Mobile floating action button whose "add" target follows the active tab. */
export function TripFab({
  mobileTab,
  isPollSelected,
  canEdit,
  online,
  canAddPollOption,
  scheduleLimitReached,
  scheduleLimitMessage,
  onAddSchedule,
  onAddPollOption,
  onAddCandidate,
  onAddExpense,
  onAddSouvenir,
}: TripFabProps) {
  const tsch = useTranslations("schedule");
  const te = useTranslations("expense");
  const ts = useTranslations("souvenir");
  const tp = useTranslations("poll");

  return (
    <Fab
      onClick={() => {
        if (mobileTab === "schedule") {
          if (isPollSelected) {
            onAddPollOption();
          } else {
            if (scheduleLimitReached) {
              toast.error(scheduleLimitMessage);
              return;
            }
            onAddSchedule();
          }
        } else if (mobileTab === "candidates") onAddCandidate();
        else if (mobileTab === "expenses") onAddExpense();
        else if (mobileTab === "souvenirs") onAddSouvenir();
      }}
      label={
        mobileTab === "schedule"
          ? isPollSelected
            ? tp("addOptionButton")
            : tsch("addSchedule")
          : mobileTab === "candidates"
            ? tsch("addCandidate")
            : mobileTab === "expenses"
              ? te("addTitle")
              : ts("addSouvenir")
      }
      hidden={
        !canEdit ||
        !online ||
        mobileTab === "bookmarks" ||
        mobileTab === "activity" ||
        (mobileTab === "schedule" && isPollSelected && !canAddPollOption)
      }
    />
  );
}
