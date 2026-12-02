/**
 * Derive the persisted per-trip carbon figures from a trip's `settings` blob
 * (which carries the carbonStats computed during planning). Returns nulls when
 * the data is absent or malformed so older/partial trips simply don't count
 * toward the sustainability dashboard rather than poisoning the aggregates.
 *
 * - carbonKg: emissions of the transit option the user selected. Trips saved before `selectedTransit`
 *   was stored fall back to the best option.
 * - savedKg:  absolute kg saved versus a typical tourist, never negative.
 */
export function deriveTripCarbon(settings: unknown): { carbonKg: number | null; savedKg: number | null } {
    const s = settings as any;
    const selected = s?.selectedTransit?.carbonKg;
    const emitted =
        typeof selected === "number" && Number.isFinite(selected) && selected >= 0
            ? selected
            : Number(s?.carbonStats?.bestOption?.carbonKg);
    const typical = Number(s?.carbonStats?.typicalTouristKg);

    const carbonKg = Number.isFinite(emitted) ? Math.round(emitted * 100) / 100 : null;
    let savedKg: number | null = null;
    if (Number.isFinite(emitted) && Number.isFinite(typical)) {
        savedKg = Math.max(0, Math.round((typical - emitted) * 100) / 100);
    }
    return { carbonKg, savedKg };
}
