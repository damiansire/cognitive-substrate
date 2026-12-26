import { GoogleGenAI, ThinkingLevel, type Part, type PartListUnion, type ThinkingConfig } from '@google/genai';
import type { AgentResponse, ChatLike, ChatTurn, FunctionDeclaration, LlmProvider } from './types';

/** The only place that names the model. Changing it means reviewing `GEMINI_THINKING` too:
 * each model accepts its own levels. */
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

/** Sent with every request. Left out, this model hardly thinks (`minimal`), and Google asks
 * for `medium` or more in agents that call tools, so they do not stop early. */
export const GEMINI_THINKING: ThinkingConfig = { thinkingLevel: ThinkingLevel.MEDIUM };

/** The API version this repo was built and used against. It is explicit because
 * `@google/genai` 3.0 moved its default to `v1`, which does not serve every model. */
const GEMINI_API_VERSION = 'v1beta';

/** Single place where a Gemini SDK client is built, so that every caller talks to the
 * same API version. */
export function createGeminiClient(): GoogleGenAI {
    return new GoogleGenAI({ apiKey: process.env['GEMINI_API_KEY'], apiVersion: GEMINI_API_VERSION });
}

/** True when a usable Gemini API key is configured — same rule the original
 * (pre-multi-provider) `gemini-agent-loop/src/client.ts#hasApiKey` used, preserved so
 * default behavior (LLM_PROVIDER unset) is byte-for-byte identical to before. */
function hasGeminiApiKey(): boolean {
    const key = process.env['GEMINI_API_KEY'];
    return !!key && !key.includes('tu_clave_aqui');
}

function turnToMessage(turn: ChatTurn): PartListUnion {
    if (turn.kind === 'text') return turn.text;
    return turn.results.map((r): Part => ({
        functionResponse: { id: r.callId, name: r.name, response: { output: r.output } }
    }));
}

class GeminiChat implements ChatLike {
    constructor(private readonly session: { sendMessage(input: { message: PartListUnion }): Promise<AgentResponse> }) {}

    async sendMessage(turn: ChatTurn): Promise<AgentResponse> {
        return this.session.sendMessage({ message: turnToMessage(turn) });
    }
}

/**
 * Wraps `@google/genai`'s stateful chat session behind the vendor-neutral `LlmProvider`
 * contract. This is a pure adapter — no behavior change from the original inline
 * implementation in `gemini-agent-loop/src/index.ts`.
 */
export class GeminiProvider implements LlmProvider {
    readonly name = 'gemini';

    constructor(private readonly model: string = DEFAULT_GEMINI_MODEL) {}

    hasApiKey(): boolean {
        return hasGeminiApiKey();
    }

    createChat(systemInstruction: string, tools: FunctionDeclaration[]): ChatLike {
        const session = createGeminiClient().chats.create({
            model: this.model,
            config: {
                systemInstruction,
                tools: [{ functionDeclarations: tools as any }],
                thinkingConfig: GEMINI_THINKING
            }
        });
        return new GeminiChat(session as any);
    }
}
