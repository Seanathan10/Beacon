/**
 * Unit tests for services/ai.ts — Gemini itself is mocked, nothing hits the network.
 */

import { jest } from '@jest/globals';

const generateContent = jest.fn(async (_req: any): Promise<any> => undefined);

const jestAny: any = jest;
jestAny.unstable_mockModule('@google/genai', () => ({
  GoogleGenAI: class {
    models = { generateContent };
  },
}));

process.env.GEMINI_API_KEY = 'test-key';
const { answerTripQuestion } = await import('../services/ai');

const ctx = { origin: 'Portland', destination: 'Seattle', itineraryType: 'cultural', localPins: [] };

let errorSpy: any;

beforeEach(() => {
  generateContent.mockReset();
  jest.spyOn(console, 'warn').mockImplementation(() => {}); // failure paths are expected here
  errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  errorSpy.mockClear(); // spyOn returns the same mock across tests, with its call history
});

describe('answerTripQuestion', () => {
  it('uses Search grounding first', async () => {
    generateContent.mockResolvedValueOnce({ text: 'grounded answer' });

    expect(await answerTripQuestion('Where to eat?', ctx)).toBe('grounded answer');
    expect(generateContent).toHaveBeenCalledTimes(1);
    expect(generateContent.mock.calls[0][0].config.tools).toEqual([{ googleSearch: {} }]);
  });

  it('retries without grounding when the grounded call fails (e.g. 429 quota)', async () => {
    generateContent.mockRejectedValueOnce(new Error('429 RESOURCE_EXHAUSTED'));
    generateContent.mockResolvedValueOnce({ text: 'plain answer' });

    expect(await answerTripQuestion('Where to eat?', ctx)).toBe('plain answer');
    expect(generateContent).toHaveBeenCalledTimes(2);
    expect(generateContent.mock.calls[1][0].config).toBeUndefined();
  });

  it('retries without grounding when the grounded answer is empty', async () => {
    generateContent.mockResolvedValueOnce({ text: '' });
    generateContent.mockResolvedValueOnce({ text: 'plain answer' });

    expect(await answerTripQuestion('Where to eat?', ctx)).toBe('plain answer');
  });

  it('returns the apology text only when both attempts fail', async () => {
    generateContent.mockRejectedValue(new Error('down'));

    expect(await answerTripQuestion('Where to eat?', ctx)).toMatch(/couldn't generate an answer/);
    expect(generateContent).toHaveBeenCalledTimes(2);
    // Total failure (bad key, retired model) must be visible at error level for log-based alerting.
    expect(errorSpy).toHaveBeenCalledTimes(1);
  });

  it('does not log an error when the ungrounded retry succeeds', async () => {
    generateContent.mockRejectedValueOnce(new Error('429 RESOURCE_EXHAUSTED'));
    generateContent.mockResolvedValueOnce({ text: 'plain answer' });

    await answerTripQuestion('Where to eat?', ctx);

    expect(errorSpy).not.toHaveBeenCalled();
  });
});
