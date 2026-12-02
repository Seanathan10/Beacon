import { describe, expect, it } from "vitest";
import type { TripPlanResult } from "@/components/TripPlanner";
import { toTripSettings } from "./trip";

const bigPolyline = "x".repeat(50_000);
const result = {
    itinerary: { summary: "s", days: [], sustainabilityTips: [], carbonOffsetSuggestions: [] },
    itineraryType: "Adventure",
    origin: "Portland, OR",
    destination: "Seattle, WA",
    durationDays: 3,
    transitOptions: [
        { mode: "flight", carbonKg: 27, duration: "PT0H47M", polyline: bigPolyline, segments: [{ polyline: bigPolyline }] },
        { mode: "driving", carbonKg: 49, duration: "PT2H55M", polyline: bigPolyline },
    ],
    ecoHotels: [],
    localPins: [],
    carbonStats: { bestOption: { mode: "flight", carbonKg: 27 }, typicalTouristKg: 100 },
    originCoords: { lat: 1, lng: 2 },
    destCoords: { lat: 3, lng: 4 },
} as unknown as TripPlanResult;

describe("toTripSettings", () => {
    it("reduces the selected option to the fields the backend reads, not a second copy of its polyline", () => {
        const settings = toTripSettings(result, 1);

        expect(settings.selectedTransit).toEqual({ mode: "driving", carbonKg: 49 });
        // The full option still travels once, in transitOptions.
        expect(settings.transitOptions).toBe(result.transitOptions);
        expect(JSON.stringify(settings.selectedTransit).length).toBeLessThan(100);
    });

    it("omits selectedTransit when nothing is selected", () => {
        expect(toTripSettings(result, null).selectedTransit).toBeUndefined();
    });

    it("carries the rest of the plan unchanged", () => {
        const settings = toTripSettings(result, 0);

        expect(settings).toMatchObject({
            origin: "Portland, OR",
            destination: "Seattle, WA",
            durationDays: 3,
            carbonStats: result.carbonStats,
            originCoords: { lat: 1, lng: 2 },
            destCoords: { lat: 3, lng: 4 },
        });
    });
});
