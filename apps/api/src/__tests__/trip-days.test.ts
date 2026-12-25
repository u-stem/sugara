import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockGetSession, mockDbQuery, mockDbUpdate } = vi.hoisted(() => ({
  mockGetSession: vi.fn(),
  mockDbQuery: {
    tripDays: {
      findFirst: vi.fn(),
    },
    tripMembers: {
      findFirst: vi.fn(),
    },
  },
  mockDbUpdate: vi.fn(),
}));

vi.mock("../lib/auth", () => ({
  auth: {
    api: {
      getSession: (...args: unknown[]) => mockGetSession(...args),
    },
  },
}));

vi.mock("../db/index", () => ({
  db: {
    query: mockDbQuery,
    update: (...args: unknown[]) => mockDbUpdate(...args),
  },
}));

vi.mock("../lib/activity-logger", () => ({
  logActivity: vi.fn().mockResolvedValue(undefined),
}));

import { tripDayRoutes } from "../routes/trip-days";
import { createTestApp, TEST_USER } from "./test-helpers";

const fakeUser = TEST_USER;
const tripId = "trip-1";
const dayId = "day-1";
const basePath = `/api/trips/${tripId}/days/${dayId}`;

describe("Trip day routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetSession.mockResolvedValue({
      user: fakeUser,
      session: { id: "session-1" },
    });
    mockDbQuery.tripMembers.findFirst.mockResolvedValue({
      tripId,
      userId: fakeUser.id,
      role: "owner",
    });
    mockDbQuery.tripDays.findFirst.mockResolvedValue({
      id: dayId,
      tripId,
      date: "2025-01-01",
      dayNumber: 1,
      memo: null,
      weatherType: null,
      weatherTypeSecondary: null,
      tempHigh: null,
      tempLow: null,
    });
  });

  describe(`PATCH ${basePath}`, () => {
    it("updates memo successfully", async () => {
      const updated = {
        id: dayId,
        tripId,
        date: "2025-01-01",
        dayNumber: 1,
        memo: "Test memo",
      };
      mockDbUpdate.mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([updated]),
          }),
        }),
      });

      const app = createTestApp(tripDayRoutes, "/api/trips");
      const res = await app.request(basePath, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memo: "Test memo" }),
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.memo).toBe("Test memo");
    });

    it("clears memo with null", async () => {
      const updated = {
        id: dayId,
        tripId,
        date: "2025-01-01",
        dayNumber: 1,
        memo: null,
      };
      mockDbUpdate.mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([updated]),
          }),
        }),
      });

      const app = createTestApp(tripDayRoutes, "/api/trips");
      const res = await app.request(basePath, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memo: null }),
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.memo).toBeNull();
    });

    it("returns 404 when viewer tries to update", async () => {
      mockDbQuery.tripMembers.findFirst.mockResolvedValue({
        tripId,
        userId: fakeUser.id,
        role: "viewer",
      });

      const app = createTestApp(tripDayRoutes, "/api/trips");
      const res = await app.request(basePath, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memo: "Test memo" }),
      });

      expect(res.status).toBe(404);
    });

    it("returns 404 when the day is deleted during the update", async () => {
      mockDbUpdate.mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([]),
          }),
        }),
      });

      const app = createTestApp(tripDayRoutes, "/api/trips");
      const res = await app.request(basePath, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memo: "Test memo" }),
      });

      expect(res.status).toBe(404);
    });

    it("returns 404 for non-existent day", async () => {
      mockDbQuery.tripDays.findFirst.mockResolvedValue(undefined);

      const app = createTestApp(tripDayRoutes, "/api/trips");
      const res = await app.request(basePath, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memo: "Test memo" }),
      });

      expect(res.status).toBe(404);
    });

    it("returns 400 for memo exceeding max length", async () => {
      const app = createTestApp(tripDayRoutes, "/api/trips");
      const res = await app.request(basePath, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memo: "a".repeat(501) }),
      });

      expect(res.status).toBe(400);
    });

    it("updates weather type successfully", async () => {
      const existing = {
        id: dayId,
        tripId,
        date: "2025-01-01",
        dayNumber: 1,
        memo: null,
        weatherType: null,
        weatherTypeSecondary: null,
        tempHigh: null,
        tempLow: null,
      };
      mockDbQuery.tripDays.findFirst.mockResolvedValue(existing);
      const updated = { ...existing, weatherType: "sunny" };
      mockDbUpdate.mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([updated]),
          }),
        }),
      });

      const app = createTestApp(tripDayRoutes, "/api/trips");
      const res = await app.request(basePath, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memo: null, weatherType: "sunny" }),
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.weatherType).toBe("sunny");
    });

    it("updates secondary weather type for 'nochi' pattern", async () => {
      const existing = {
        id: dayId,
        tripId,
        date: "2025-01-01",
        dayNumber: 1,
        memo: null,
        weatherType: "sunny",
        weatherTypeSecondary: null,
        tempHigh: null,
        tempLow: null,
      };
      mockDbQuery.tripDays.findFirst.mockResolvedValue(existing);
      const updated = { ...existing, weatherTypeSecondary: "cloudy" };
      mockDbUpdate.mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([updated]),
          }),
        }),
      });

      const app = createTestApp(tripDayRoutes, "/api/trips");
      const res = await app.request(basePath, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memo: null, weatherType: "sunny", weatherTypeSecondary: "cloudy" }),
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.weatherTypeSecondary).toBe("cloudy");
    });

    it("clears weather with null", async () => {
      const existing = {
        id: dayId,
        tripId,
        date: "2025-01-01",
        dayNumber: 1,
        memo: null,
        weatherType: "sunny",
        weatherTypeSecondary: "cloudy",
        tempHigh: 25,
        tempLow: 15,
      };
      mockDbQuery.tripDays.findFirst.mockResolvedValue(existing);
      const updated = {
        ...existing,
        weatherType: null,
        weatherTypeSecondary: null,
        tempHigh: null,
        tempLow: null,
      };
      mockDbUpdate.mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([updated]),
          }),
        }),
      });

      const app = createTestApp(tripDayRoutes, "/api/trips");
      const res = await app.request(basePath, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          memo: null,
          weatherType: null,
          weatherTypeSecondary: null,
          tempHigh: null,
          tempLow: null,
        }),
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.weatherType).toBeNull();
    });

    it("updates temperatures successfully", async () => {
      const existing = {
        id: dayId,
        tripId,
        date: "2025-01-01",
        dayNumber: 1,
        memo: null,
        weatherType: "sunny",
        weatherTypeSecondary: null,
        tempHigh: null,
        tempLow: null,
      };
      mockDbQuery.tripDays.findFirst.mockResolvedValue(existing);
      const updated = { ...existing, tempHigh: 30, tempLow: 20 };
      mockDbUpdate.mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([updated]),
          }),
        }),
      });

      const app = createTestApp(tripDayRoutes, "/api/trips");
      const res = await app.request(basePath, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memo: null, weatherType: "sunny", tempHigh: 30, tempLow: 20 }),
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.tempHigh).toBe(30);
      expect(body.tempLow).toBe(20);
    });

    it("returns 400 for invalid weather type", async () => {
      const app = createTestApp(tripDayRoutes, "/api/trips");
      const res = await app.request(basePath, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memo: null, weatherType: "hurricane" }),
      });

      expect(res.status).toBe(400);
    });
  });
});
