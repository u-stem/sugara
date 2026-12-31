import type { ScheduleResponse, TripResponse } from "@sugara/shared";
import { Workbook } from "exceljs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type ExportOptions, exportTripToExcel } from "../export";

// export.test.ts mocks exceljs, so it cannot notice when a bumped transitive
// dependency breaks the workbook. This file must keep using the real library.
//
// Vitest loads the Node entry (excel.js). The browser entry
// (dist/exceljs.min.js) ships with its dependencies bundled, so package.json
// overrides do not reach it and this file does not cover it. glob and minimatch
// are only loaded here, never called, so only load-time failures are caught.

function makeSchedule(overrides: Partial<ScheduleResponse> = {}): ScheduleResponse {
  return {
    id: "s1",
    name: "東京タワー",
    category: "sightseeing",
    address: "東京都港区芝公園4-2-8",
    startTime: "09:00:00",
    endTime: "11:00:00",
    sortOrder: 0,
    memo: 'Tom & Jerry <"view">',
    urls: ["https://example.com/a?x=1&y=2", "https://example.com/b"],
    departurePlace: null,
    arrivalPlace: null,
    transportMethod: null,
    color: "blue",
    endDayOffset: null,
    updatedAt: "2025-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeTrip(): TripResponse {
  return {
    id: "t1",
    title: "Tokyo Trip",
    destination: "Tokyo",
    startDate: "2025-04-01",
    endDate: "2025-04-01",
    status: "planned",
    coverImageUrl: null,
    coverImagePosition: 50,
    shareChannelKey: null,
    currency: "JPY",
    role: "owner",
    days: [
      {
        id: "d1",
        dayNumber: 1,
        date: "2025-04-01",
        memo: null,
        patterns: [
          {
            id: "p1",
            label: "晴れ",
            isDefault: true,
            sortOrder: 0,
            schedules: [
              makeSchedule(),
              makeSchedule({
                id: "s2",
                name: "Lunch",
                address: null,
                startTime: "12:30:00",
                endTime: null,
                sortOrder: 1,
                memo: null,
                urls: [],
              }),
            ],
          },
          {
            id: "p2",
            label: "雨",
            isDefault: false,
            sortOrder: 1,
            schedules: [makeSchedule({ id: "s3", name: "Museum", memo: null, urls: [] })],
          },
        ],
      },
    ],
    candidates: [],
    scheduleCount: 3,
    expenseCount: 0,
    memberCount: 1,
    poll: null,
    mapsEnabled: false,
  };
}

function readBytes(blob: Blob): Promise<ArrayBuffer> {
  // jsdom's Blob has no arrayBuffer()
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

describe("exportTripToExcel with the real exceljs", () => {
  const createObjectURL = vi.fn<(blob: Blob) => string>();

  beforeEach(() => {
    createObjectURL.mockReset().mockReturnValue("blob:test");
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  async function exportAndReadBack(
    options: Pick<ExportOptions, "fields" | "patternMode">,
  ): Promise<{ name: string; rows: unknown[][] }[]> {
    await exportTripToExcel(makeTrip(), {
      includeCandidates: false,
      includeExpenses: false,
      ...options,
    });

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const workbook = new Workbook();
    await workbook.xlsx.load(await readBytes(createObjectURL.mock.calls[0][0]));

    return workbook.worksheets.map((sheet) => ({
      name: sheet.name,
      rows: Array.from({ length: sheet.rowCount }, (_, r) =>
        Array.from({ length: sheet.columnCount }, (_, c) => sheet.getCell(r + 1, c + 1).value),
      ),
    }));
  }

  it("writes an itinerary sheet with a header row and every schedule row", async () => {
    const sheets = await exportAndReadBack({
      patternMode: "patternColumn",
      fields: ["dayNumber", "startTime", "endTime", "name", "address", "urls", "memo", "pattern"],
    });

    expect(sheets).toEqual([
      {
        name: "Itinerary",
        rows: [
          ["Day", "Start Time", "End Time", "Name", "Address", "URL", "Memo", "Pattern"],
          [
            1,
            "09:00",
            "11:00",
            "東京タワー",
            "東京都港区芝公園4-2-8",
            "https://example.com/a?x=1&y=2\nhttps://example.com/b",
            'Tom & Jerry <"view">',
            "晴れ",
          ],
          [1, "12:30", "", "Lunch", "", "", "", "晴れ"],
          [1, "09:00", "11:00", "Museum", "東京都港区芝公園4-2-8", "", "", "雨"],
        ],
      },
    ]);
  });

  it("writes one sheet per pattern in separateSheets mode", async () => {
    const sheets = await exportAndReadBack({
      patternMode: "separateSheets",
      fields: ["name", "startTime"],
    });

    expect(sheets).toEqual([
      {
        name: "晴れ",
        rows: [
          ["Name", "Start Time"],
          ["東京タワー", "09:00"],
          ["Lunch", "12:30"],
        ],
      },
      {
        name: "雨",
        rows: [
          ["Name", "Start Time"],
          ["Museum", "09:00"],
        ],
      },
    ]);
  });
});
