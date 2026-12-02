/**
 * Personal carbon dashboard aggregation tests (Stage 4).
 * Covers GET /api/me/carbon-stats: summation, savings %, monthly grouping,
 * owner isolation, and exclusion of trips without carbon data.
 */
import request from 'supertest';
import { createTestApp, createTestUser } from './helpers/testApp';

let app: any;

beforeAll(async () => {
    app = await createTestApp();
});

function saveTripWithCarbon(token: string, bestCarbonKg: number | null, typicalKg: number) {
    const settings: Record<string, any> = { origin: 'A', destination: 'B', durationDays: 3 };
    if (bestCarbonKg !== null) {
        settings.carbonStats = {
            bestOption: { mode: 'train', carbonKg: bestCarbonKg },
            typicalTouristKg: typicalKg,
        };
    }
    return request(app)
        .post('/api/trip/save')
        .set('Authorization', `Bearer ${token}`)
        .send({ itinerary: { summary: 'x' }, itineraryType: 'Adventure', settings });
}

function getStats(token: string) {
    return request(app).get('/api/me/carbon-stats').set('Authorization', `Bearer ${token}`);
}

describe('GET /api/me/carbon-stats', () => {
    it('requires authentication', async () => {
        const res = await request(app).get('/api/me/carbon-stats');
        expect(res.status).toBe(401);
    });

    it('returns zeros when the user has no trips with carbon data', async () => {
        const user = await createTestUser('carbon-empty@example.com');
        const res = await getStats(user.token);
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({
            tripCount: 0,
            totalCarbonKg: 0,
            totalSavedKg: 0,
            avgSavingsPct: 0,
            byMonth: [],
        });
    });

    it('aggregates carbon and savings across trips', async () => {
        const user = await createTestUser('carbon-agg@example.com');
        await saveTripWithCarbon(user.token, 100, 300); // saved 200
        await saveTripWithCarbon(user.token, 50, 150);  // saved 100

        const res = await getStats(user.token);
        expect(res.body.tripCount).toBe(2);
        expect(res.body.totalCarbonKg).toBe(150);
        expect(res.body.totalSavedKg).toBe(300);
        // typical total = 150 + 300 = 450; saved share = 300/450 = 67%
        expect(res.body.avgSavingsPct).toBe(67);
        expect(res.body.offsetCostUsd).toBeCloseTo(2.25, 2);
        expect(res.body.byMonth).toHaveLength(1);
        expect(res.body.byMonth[0]).toMatchObject({ count: 2, carbonKg: 150, savedKg: 300 });
    });

    it('does not double count a trip that was also shared', async () => {
        const user = await createTestUser('carbon-shared@example.com');
        await saveTripWithCarbon(user.token, 100, 300); // saved 200
        // Sharing publishes a snapshot copy of the same trip; it must not add a second trip.
        for (let i = 0; i < 2; i++) {
            await request(app)
                .post('/api/share')
                .set('Authorization', `Bearer ${user.token}`)
                .send({
                    itinerary: { summary: 'x' },
                    itineraryType: 'Adventure',
                    settings: { carbonStats: { bestOption: { mode: 'train', carbonKg: 100 }, typicalTouristKg: 300 } },
                });
        }

        const res = await getStats(user.token);
        expect(res.body.tripCount).toBe(1);
        expect(res.body.totalCarbonKg).toBe(100);
        expect(res.body.totalSavedKg).toBe(200);
        expect(res.body.byMonth[0]).toMatchObject({ count: 1, savedKg: 200 });
    });

    describe('rejects figures no real trip can produce (the client supplies them)', () => {
        const saveForged = (token: string, selectedKg: number, typicalKg: number) =>
            request(app)
                .post('/api/trip/save')
                .set('Authorization', `Bearer ${token}`)
                .send({
                    itinerary: { summary: 'x' },
                    itineraryType: 'Adventure',
                    settings: {
                        selectedTransit: { mode: 'driving', carbonKg: selectedKg },
                        carbonStats: { bestOption: { mode: 'flight', carbonKg: selectedKg }, typicalTouristKg: typicalKg },
                    },
                });

        it.each([
            ['a huge typical-tourist figure', 0, 1e9],
            ['a huge emissions figure', 1e9, 1e9 + 100],
        ])('stores no carbon data for %s, so it cannot reach the dashboard or leaderboard', async (_label, selectedKg, typicalKg) => {
            const user = await createTestUser(`forged-${selectedKg}@example.com`);
            const saved = await saveForged(user.token, selectedKg, typicalKg);
            expect(saved.status).toBe(201); // the trip itself still saves

            const stats = await getStats(user.token);
            expect(stats.body.tripCount).toBe(0);
            expect(stats.body.totalSavedKg).toBe(0);

            const board = await request(app).get('/api/leaderboard').set('Authorization', `Bearer ${user.token}`);
            expect(board.body.items.map((r: any) => r.accountID)).not.toContain(user.userId);
        });

        it('still accepts the largest realistic trip', async () => {
            const user = await createTestUser('forged-ok@example.com');
            await saveForged(user.token, 1800, 2500); // ~20,000 km flight vs a typical tourist

            const stats = await getStats(user.token);
            expect(stats.body.totalCarbonKg).toBe(1800);
            expect(stats.body.totalSavedKg).toBe(700);
        });
    });

    describe('credits the transit the user selected, not the best option', () => {
        const save = (token: string, selectedCarbonKg: number | undefined, typicalKg: number) =>
            request(app)
                .post('/api/trip/save')
                .set('Authorization', `Bearer ${token}`)
                .send({
                    itinerary: { summary: 'x' },
                    itineraryType: 'Adventure',
                    settings: {
                        ...(selectedCarbonKg !== undefined && { selectedTransit: { mode: 'driving', carbonKg: selectedCarbonKg } }),
                        carbonStats: { bestOption: { mode: 'flight', carbonKg: 27 }, typicalTouristKg: typicalKg },
                    },
                });

        it('uses the selected option when one was saved', async () => {
            const user = await createTestUser('carbon-selected@example.com');
            await save(user.token, 49, 100); // picked driving (49) although flying (27) was the best option

            const res = await getStats(user.token);
            expect(res.body.totalCarbonKg).toBe(49);
            expect(res.body.totalSavedKg).toBe(51);
        });

        it('falls back to the best option for trips saved without a selection', async () => {
            const user = await createTestUser('carbon-nosel@example.com');
            await save(user.token, undefined, 100);

            const res = await getStats(user.token);
            expect(res.body.totalCarbonKg).toBe(27);
            expect(res.body.totalSavedKg).toBe(73);
        });

        it('never reports negative savings when the selection is worse than a typical tourist', async () => {
            const user = await createTestUser('carbon-worse@example.com');
            await save(user.token, 120, 100);

            const res = await getStats(user.token);
            expect(res.body.totalCarbonKg).toBe(120);
            expect(res.body.totalSavedKg).toBe(0);
        });
    });

    it('excludes trips that carry no carbon data', async () => {
        const user = await createTestUser('carbon-nodata@example.com');
        await saveTripWithCarbon(user.token, 80, 200); // counts
        await saveTripWithCarbon(user.token, null, 0);  // no carbonStats → excluded

        const res = await getStats(user.token);
        expect(res.body.tripCount).toBe(1);
        expect(res.body.totalCarbonKg).toBe(80);
        expect(res.body.totalSavedKg).toBe(120);
    });

    it('never counts another user\'s trips', async () => {
        const owner = await createTestUser('carbon-owner@example.com');
        const other = await createTestUser('carbon-other@example.com');
        await saveTripWithCarbon(owner.token, 100, 300);

        const res = await getStats(other.token);
        expect(res.body.tripCount).toBe(0);
        expect(res.body.totalSavedKg).toBe(0);
    });
});
