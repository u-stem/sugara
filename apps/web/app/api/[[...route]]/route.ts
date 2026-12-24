import { app } from "@sugara/api";

export const preferredRegion = "hnd1";

// Ceiling (not a fixed runtime) so the daily weather cron, which fetches ~58 JMA
// offices in small concurrent batches, has headroom even if several offices hit
// their per-request timeout. Normal requests finish in well under a second.
export const maxDuration = 60;

// Wrapped instead of exporting app.fetch directly: Next.js passes its route
// context as the second argument, which Hono would take as c.env.
const handler = (request: Request) => app.fetch(request);

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
