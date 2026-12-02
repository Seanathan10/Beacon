/**
 * Derive the persisted per-trip carbon figures from a trip's `settings` blob
 * (which carries the carbonStats computed during planning). Returns nulls when
 * the data is absent or malformed so older/partial trips simply don't count
 * toward the sustainability dashboard rather than poisoning the aggregates.
 *
 * - carbonKg: emissions of the transit option the user selected. Trips saved before `selectedTransit`
 *   was stored fall back to the best option.
 * - savedKg:  absolute kg saved versus a typical tourist, never negative.
 *
 * The client supplies these figures (the server never sees the plan), so any figure no real trip can
 * produce (negative, or above MAX_TRIP_KG) marks the blob as forged/corrupt and yields no carbon data.
 * ponytail: this only stops absurd values; plausible-looking inflation needs server-signed plans.
 */
const MAX_TRIP_KG = 25_000; // longest possible flight (~20,000 km) is ~2,300 kg; a typical-tourist baseline is lower
const outOfRange = (n: unknown) => typeof n === "number" && Number.isFinite(n) && (n < 0 || n > MAX_TRIP_KG);

export function deriveTripCarbon(settings: unknown): { carbonKg: number | null; savedKg: number | null } {
    const s = settings as any;
    const selected = s?.selectedTransit?.carbonKg;
    const best = Number(s?.carbonStats?.bestOption?.carbonKg);
    const typical = Number(s?.carbonStats?.typicalTouristKg);
    if ([selected, best, typical].some(outOfRange)) return { carbonKg: null, savedKg: null };

    const emitted = typeof selected === "number" && Number.isFinite(selected) ? selected : best;

    const carbonKg = Number.isFinite(emitted) ? Math.round(emitted * 100) / 100 : null;
    let savedKg: number | null = null;
    if (Number.isFinite(emitted) && Number.isFinite(typical)) {
        savedKg = Math.max(0, Math.round((typical - emitted) * 100) / 100);
    }
    return { carbonKg, savedKg };
}
