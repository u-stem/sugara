"use client";

import { APIProvider } from "@vis.gl/react-google-maps";

const MAPS_LIBRARIES: ("places" | "geometry")[] = ["places", "geometry"];

export function MapsProvider({
  enabled,
  children,
}: {
  enabled: boolean;
  children: React.ReactNode;
}) {
  if (!enabled) return <>{children}</>;
  return (
    <APIProvider
      apiKey={process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? ""}
      libraries={MAPS_LIBRARIES}
    >
      {children}
    </APIProvider>
  );
}
