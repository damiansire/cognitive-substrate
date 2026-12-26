import { describe, it, expect, vi, afterEach } from 'vitest';
import { GeminiProvider } from './gemini';

afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

describe('GeminiProvider', () => {
    // The real SDK runs here and only `fetch` is fake: the version lives in the URL that
    // the SDK builds, so replacing the client would hide a change of its default.
    it('talks to the v1beta API, not to the default of the SDK', async () => {
        const urls: string[] = [];
        vi.stubEnv('GEMINI_API_KEY', 'placeholder');
        vi.stubGlobal('fetch', async (url: string | URL) => {
            urls.push(String(url));
            return Response.json({ candidates: [{ content: { role: 'model', parts: [{ text: 'hi' }] } }] });
        });

        const reply = await new GeminiProvider().createChat('sys', []).sendMessage({ kind: 'text', text: 'hello' });

        expect(reply.text).toBe('hi');
        expect(urls).toEqual([expect.stringContaining('/v1beta/models/')]);
    });
});
