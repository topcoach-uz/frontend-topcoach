import { describe, expect, it } from "vitest";
import { band } from "./model";

describe("band", () => {
  it("uses the Academic table by default", () => {
    expect(band(30)).toBe(7);
    expect(band(39)).toBe(9);
    expect(band(0)).toBe(0);
  });
  it("uses the General Training table for GT reading", () => {
    expect(band(30, { generalReading: true })).toBe(6);
    expect(band(34, { generalReading: true })).toBe(7);
    expect(band(39, { generalReading: true })).toBe(8.5);
    expect(band(40, { generalReading: true })).toBe(9);
  });
});
