"use client";

import type { ComponentProps } from "react";
import { MapPanel } from "./map-panel";

/** Mobile map tab: the map needs an explicit height because the tab itself has none. */
export function MapTab(props: ComponentProps<typeof MapPanel>) {
  return (
    <div className="h-[calc(100svh-14rem)]">
      <MapPanel {...props} />
    </div>
  );
}
