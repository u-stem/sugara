"use client";

import { DragOverlay, defaultDropAnimation } from "@dnd-kit/core";
import type { ScheduleResponse } from "@sugara/shared";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { SCHEDULE_COLOR_CLASSES } from "@/lib/colors";
import { CATEGORY_ICONS } from "@/lib/icons";
import { cn } from "@/lib/utils";

type DragItem = Pick<ScheduleResponse, "name" | "category" | "color">;

export function TripDragOverlay({ activeDragItem }: { activeDragItem: DragItem | null }) {
  // document.body is unavailable during SSR, so the portal waits for mount
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  const Icon = activeDragItem ? CATEGORY_ICONS[activeDragItem.category] : null;
  return createPortal(
    <DragOverlay dropAnimation={defaultDropAnimation}>
      {activeDragItem && Icon && (
        <div className="flex w-max items-center gap-2 rounded-md border bg-card p-2 shadow-lg opacity-90">
          <div
            className={cn(
              "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white",
              SCHEDULE_COLOR_CLASSES[activeDragItem.color].bg,
            )}
          >
            <Icon className="h-3 w-3" />
          </div>
          <span className="whitespace-nowrap text-sm font-medium">{activeDragItem.name}</span>
        </div>
      )}
    </DragOverlay>,
    document.body,
  );
}
