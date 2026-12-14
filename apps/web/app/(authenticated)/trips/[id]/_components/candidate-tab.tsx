"use client";

import { useTranslations } from "next-intl";
import type { ComponentProps } from "react";
import { CandidatePanel } from "@/components/candidate-panel";

type CandidatePanelProps = ComponentProps<typeof CandidatePanel>;

type CandidateTabProps = Pick<
  CandidatePanelProps,
  | "tripId"
  | "candidates"
  | "onRefresh"
  | "onCacheWritten"
  | "disabled"
  | "scheduleLimitReached"
  | "scheduleLimitMessage"
  | "maxEndDayOffset"
  | "onSaveToBookmark"
  | "onReorderCandidate"
  | "currency"
> & {
  currentDayId: string | null;
  currentPatternId: string | null;
  addOpen: boolean;
  onAddOpenChange: ((open: boolean) => void) | undefined;
};

/** Mobile candidates tab. Candidates need a day to be assigned to, so it is empty until one exists. */
export function CandidateTab({
  currentDayId,
  currentPatternId,
  addOpen,
  onAddOpenChange,
  ...panelProps
}: CandidateTabProps) {
  const tsch = useTranslations("schedule");
  if (!currentDayId || !currentPatternId) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        {tsch("schedulesNotAvailable", { feature: tsch("candidates") })}
      </p>
    );
  }
  return (
    <div className="rounded-lg border bg-card p-4">
      <CandidatePanel
        {...panelProps}
        currentDayId={currentDayId}
        currentPatternId={currentPatternId}
        draggable={false}
        addDialogOpen={addOpen}
        onAddDialogOpenChange={onAddOpenChange}
      />
    </div>
  );
}
