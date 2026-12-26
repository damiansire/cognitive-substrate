import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { GeminiProvider, DEFAULT_GEMINI_MODEL } from './gemini';

// The real SDK runs here and only `fetch` is fake: the version lives in the URL that
// the SDK builds, so replacing the client would hide a change of its default.
describe('GeminiProvider', () => {
    let requests: { url: string; body: { generationConfig: unknown; contents: { parts: unknown[] }[] } }[];
    let replyParts: object[];

    beforeEach(() => {
        requests = [];
        replyParts = [{ text: 'hi' }];
        vi.stubEnv('GEMINI_API_KEY', 'placeholder');
        vi.stubGlobal('fetch', async (url: string | URL, init: { body: string }) => {
            requests.push({ url: String(url), body: JSON.parse(init.body) });
            return Response.json({ candidates: [{ content: { role: 'model', parts: replyParts } }] });
        });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.unstubAllEnvs();
    });

    it('talks to the v1beta API, not to the default of the SDK', async () => {
        const reply = await new GeminiProvider().createChat('sys', []).sendMessage({ kind: 'text', text: 'hello' });

        expect(reply.text).toBe('hi');
        expect(requests.map((r) => r.url)).toEqual([
            expect.stringContaining(`/v1beta/models/${DEFAULT_GEMINI_MODEL}:`)
        ]);
    });

    it('asks for medium thinking and sends no sampling parameters', async () => {
        await new GeminiProvider().createChat('sys', []).sendMessage({ kind: 'text', text: 'hello' });

        expect(requests[0].body.generationConfig).toEqual({ thinkingConfig: { thinkingLevel: 'MEDIUM' } });
    });

    // Gemini 3 answers 400 when a function call comes back without its signature.
    it('gives back the signature of a function call, and its id with the result', async () => {
        const call = { functionCall: { id: 'c1', name: 'readFile', args: {} }, thoughtSignature: 'c2ln' };
        const chat = new GeminiProvider().createChat('sys', []);
        replyParts = [call];
        await chat.sendMessage({ kind: 'text', text: 'hello' });

        await chat.sendMessage({ kind: 'toolResults', results: [{ callId: 'c1', name: 'readFile', output: 'x' }] });

        const [, modelTurn, toolTurn] = requests[1].body.contents;
        expect(modelTurn.parts).toEqual([call]);
        expect(toolTurn.parts).toEqual([
            { functionResponse: { id: 'c1', name: 'readFile', response: { output: 'x' } } }
        ]);
    });
});
