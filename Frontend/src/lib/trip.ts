import type { TripPlanResult } from "@/components/TripPlanner";
import { ApiError } from "./api";

/** The stored itinerary blob: a partial TripPlanResult under `settings`. */
export type StoredTrip = {
    itinerary: TripPlanResult["itinerary"];
    itineraryType?: string;
    isPublic?: boolean;
    settings?: Partial<TripPlanResult>;
};

/**
 * The `settings` blob sent on Save and Share. The selected option is reduced to the fields the backend reads
 * (mode, carbonKg): the full option, polyline and all, already travels once in transitOptions.
 */
export function toTripSettings(result: TripPlanResult, selectedTransitIndex: number | null) {
    const selected = selectedTransitIndex !== null ? result.transitOptions[selectedTransitIndex] : undefined;
    return {
        origin: result.origin,
        destination: result.destination,
        durationDays: result.durationDays,
        transitOptions: result.transitOptions,
        ecoHotels: result.ecoHotels,
        localPins: result.localPins,
        selectedTransit: selected && { mode: selected.mode, carbonKg: selected.carbonKg },
        carbonStats: result.carbonStats,
        originCoords: result.originCoords,
        destCoords: result.destCoords,
    };
}

/**
 * What to tell the user when "Ask Our AI" fails. A 401 means the cookie expired while `isLoggedIn` is still set in
 * localStorage (there is no central 401 handling), and retrying can never work until they log in again.
 */
export function askFailureMessage(err: unknown): string {
    return err instanceof ApiError && err.status === 401
        ? "Your session has expired. Please log in again to ask questions."
        : "Sorry, I could not get an answer at this time.";
}

/** Flatten a stored trip blob into a full TripPlanResult (settings hoisted, defaults applied). */
export function toTripPlanResult(data: StoredTrip): TripPlanResult {
    return {
        itinerary: data.itinerary,
        itineraryType: data.itineraryType || "Adventure",
        origin: data.settings?.origin || "Unknown",
        destination: data.settings?.destination || "Unknown",
        durationDays: data.settings?.durationDays || 7,
        transitOptions: data.settings?.transitOptions || [],
        ecoHotels: data.settings?.ecoHotels || [],
        localPins: data.settings?.localPins || [],
        carbonStats: data.settings?.carbonStats || {
            bestOption: { mode: "unknown", carbonKg: 0 },
            worstOption: { mode: "unknown", carbonKg: 0 },
            typicalTouristKg: 0,
            savingsVsTypical: 0,
            offsetCostUsd: 0,
        },
        originCoords: data.settings?.originCoords,
        destCoords: data.settings?.destCoords,
        routePolylines: data.settings?.routePolylines || [],
    };
}
