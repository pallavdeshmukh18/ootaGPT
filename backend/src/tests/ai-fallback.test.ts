import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
const sdk = vi.hoisted(() => ({ generate: vi.fn(), options: vi.fn() }));
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    constructor(options: unknown) {
      sdk.options(options);
    }
    models = { generateContent: sdk.generate };
  },
}));
import { env } from "../config/env.js";
import { requestStructuredAI, generateAI } from "../services/ai.js";
import { generateSchedule } from "../services/schedule.js";
import { days } from "../validators/schemas.js";
const schema = z.object({ summary: z.string() });
const success = { summary: "Synthetic suggestion" };
const json = (content: unknown = success) =>
  new Response(
    JSON.stringify({
      choices: [{ message: { content: JSON.stringify(content) } }],
      usage: { prompt_tokens: 50, completion_tokens: 10 },
    }),
  );
const original = { ...env };
let logs: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  Object.assign(env, {
    GROQ_API_KEY: "test-groq",
    GROQ_MODEL: "test-model",
    GEMINI_API_KEY: "test-gemini",
    GEMINI_MODEL: "gemini-3.5-flash-lite",
  });
  sdk.generate.mockReset().mockResolvedValue({
    text: JSON.stringify(success),
    usageMetadata: { promptTokenCount: 50, candidatesTokenCount: 10 },
  });
  sdk.options.mockClear();
  logs = vi.spyOn(console, "info").mockImplementation(() => {});
});
afterEach(() => {
  Object.assign(env, original);
  vi.restoreAllMocks();
  vi.useRealTimers();
});
const run = (fetcher: typeof fetch) =>
  requestStructuredAI(
    { privateData: "do not log" },
    schema,
    "system instructions",
    fetcher,
  );
describe("shared provider fallback", () => {
  it("uses Groq success immediately and logs only safe metadata", async () => {
    const fetcher = vi.fn().mockResolvedValue(json());
    expect(await run(fetcher)).toEqual({
      data: success,
      provider: "groq",
      model: "test-model",
    });
    expect(sdk.generate).not.toHaveBeenCalled();
    const entries = JSON.stringify(logs.mock.calls);
    expect(entries).toContain("inputTokens");
    expect(entries).not.toMatch(
      /test-groq|test-gemini|privateData|do not log|system instructions/,
    );
  });
  it.each([429, 500, 502, 503, 504, 401, 403, 404])(
    "falls back exactly once for HTTP %s",
    async (status) => {
      const fetcher = vi
        .fn()
        .mockResolvedValue(
          new Response(
            JSON.stringify({ error: { message: "PRIVATE PROVIDER RESPONSE" } }),
            { status },
          ),
        );
      expect((await run(fetcher)).provider).toBe("gemini");
      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(sdk.generate).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(logs.mock.calls)).not.toContain(
        "PRIVATE PROVIDER RESPONSE",
      );
    },
  );
  it("does not wait or retry quota exhaustion", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        new Response(
          JSON.stringify({ error: { code: "insufficient_quota" } }),
          { status: 429, headers: { "retry-after": "600" } },
        ),
      );
    await run(fetcher);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(sdk.generate).toHaveBeenCalledTimes(1);
  });
  it.each(["not json", "{}"])(
    "falls back for invalid output %s",
    async (content) => {
      const fetcher = vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ choices: [{ message: { content } }] })),
        );
      expect((await run(fetcher)).provider).toBe("gemini");
      expect(fetcher).toHaveBeenCalledTimes(1);
    },
  );
  it("falls back for provider-side JSON and unsupported-model errors", async () => {
    for (const code of [
      "json_validate_failed",
      "model_decommissioned",
      "unsupported_model",
    ]) {
      expect(
        (
          await run(
            vi.fn().mockResolvedValue(
              new Response(JSON.stringify({ error: { code } }), {
                status: 400,
              }),
            ),
          )
        ).provider,
      ).toBe("gemini");
    }
  });
  it("falls back for connection errors", async () => {
    expect(
      (await run(vi.fn().mockRejectedValue(new TypeError("network secret"))))
        .provider,
    ).toBe("gemini");
  });
  it("aborts stalled Groq at 14s and uses only the remaining budget", async () => {
    vi.useFakeTimers();
    let signal: AbortSignal | undefined;
    const fetcher = vi.fn().mockImplementation((_url, init) => {
      signal = init.signal;
      return new Promise(() => {});
    });
    const result = run(fetcher);
    await vi.advanceTimersByTimeAsync(14000);
    expect((await result).provider).toBe("gemini");
    expect(signal?.aborted).toBe(true);
    expect(sdk.options.mock.calls[0][0].httpOptions).toEqual({
      timeout: 15000,
      retryOptions: { attempts: 1 },
    });
    expect(sdk.generate.mock.calls[0][0].config.abortSignal.aborted).toBe(true);
  });
  it("does not start Gemini without enough remaining time", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(0);
    const fetcher = vi.fn().mockImplementation(async () => {
      vi.setSystemTime(29500);
      return new Response("", { status: 429 });
    });
    await expect(run(fetcher)).rejects.toThrow(
      "AI services are temporarily unavailable",
    );
    expect(sdk.generate).not.toHaveBeenCalled();
  });
  it("bounds a stalled Gemini and the total deadline", async () => {
    vi.useFakeTimers();
    sdk.generate.mockImplementation(() => new Promise(() => {}));
    const result = expect(
      run(vi.fn().mockImplementation(() => new Promise(() => {}))),
    ).rejects.toThrow("AI services are temporarily unavailable");
    await vi.advanceTimersByTimeAsync(29000);
    await result;
    expect(sdk.generate).toHaveBeenCalledTimes(1);
  });
  it("supports Gemini alone and identical instructions/schema with no retries", async () => {
    env.GROQ_API_KEY = "";
    const fetcher = vi.fn();
    expect((await run(fetcher)).provider).toBe("gemini");
    expect(fetcher).not.toHaveBeenCalled();
    const call = sdk.generate.mock.calls[0][0];
    expect(call.contents).toBe(JSON.stringify({ privateData: "do not log" }));
    expect(call.config).toMatchObject({
      systemInstruction: "system instructions",
      responseMimeType: "application/json",
      maxOutputTokens: 3072,
    });
    expect(call.config.responseJsonSchema.required).toContain("summary");
  });
  it("does not use fallback for application serialization errors", async () => {
    const payload: { circular?: unknown } = {};
    payload.circular = payload;
    const fetcher = vi.fn();
    await expect(
      requestStructuredAI(payload, schema, "system", fetcher),
    ).rejects.toThrow();
    expect(fetcher).not.toHaveBeenCalled();
    expect(sdk.generate).not.toHaveBeenCalled();
  });
  it("supports Groq alone", async () => {
    env.GEMINI_API_KEY = "";
    expect((await run(vi.fn().mockResolvedValue(json()))).provider).toBe(
      "groq",
    );
    expect(sdk.generate).not.toHaveBeenCalled();
  });
  it("handles missing/partial configuration without calling providers", async () => {
    env.GROQ_API_KEY = "";
    env.GEMINI_MODEL = "";
    const fetcher = vi.fn();
    await expect(run(fetcher)).rejects.toThrow("Configure GROQ_API_KEY");
    expect(fetcher).not.toHaveBeenCalled();
    expect(sdk.generate).not.toHaveBeenCalled();
  });
  it.each(["{}", "not json"])(
    "rejects invalid Gemini output %s",
    async (text) => {
      sdk.generate.mockResolvedValue({ text });
      await expect(
        run(vi.fn().mockResolvedValue(new Response("", { status: 429 }))),
      ).rejects.toThrow("AI services are temporarily unavailable");
    },
  );
  it("returns the friendly final error when both providers fail", async () => {
    sdk.generate.mockRejectedValue({ status: 429, message: "private key" });
    await expect(
      run(vi.fn().mockResolvedValue(new Response("", { status: 503 }))),
    ).rejects.toThrow(
      "AI services are temporarily unavailable. Please try again later.",
    );
    expect(JSON.stringify(logs.mock.calls)).not.toContain("private key");
  });
  it.each([
    {
      choices: [
        { message: { refusal: "blocked", content: JSON.stringify(success) } },
      ],
    },
    {
      choices: [{ finish_reason: "content_filter", message: { content: "" } }],
    },
  ])("never falls back after Groq safety refusal", async (body) => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify(body)));
    await expect(run(fetcher)).rejects.toThrow("safety restrictions");
    expect(sdk.generate).not.toHaveBeenCalled();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("never falls back after Groq safety error", async () => {
    await expect(
      run(
        vi
          .fn()
          .mockResolvedValue(
            new Response(
              JSON.stringify({ error: { code: "content_policy_violation" } }),
              { status: 400 },
            ),
          ),
      ),
    ).rejects.toThrow("safety restrictions");
    expect(sdk.generate).not.toHaveBeenCalled();
  });
  it("honours Gemini safety feedback even with parseable JSON", async () => {
    sdk.generate.mockResolvedValue({
      text: JSON.stringify(success),
      candidates: [{ finishReason: "SAFETY" }],
    });
    await expect(
      run(vi.fn().mockResolvedValue(new Response("", { status: 429 }))),
    ).rejects.toThrow("safety restrictions");
  });
  it("covers insight, schedule generation and revisions via the shared service", async () => {
    const weeklyMenu = days.map((day) => ({
      day,
      reason: "Variety",
      breakfast: ["Poha"],
      lunch: ["Dal"],
      snacks: ["Tea"],
      dinner: ["Rice"],
    }));
    sdk.generate.mockResolvedValueOnce({
      text: JSON.stringify({
        ...success,
        weeklyMenu,
        insights: [],
        recommendations: [],
        quantitySuggestions: [],
        suggestedPurchases: [],
      }),
    });
    expect(
      (
        await generateAI(
          {},
          vi.fn().mockResolvedValue(new Response("", { status: 429 })),
        )
      ).provider,
    ).toBe("gemini");
    for (const payload of [
      {},
      { previousSchedule: weeklyMenu, additionalInstructions: "More variety" },
    ]) {
      sdk.generate.mockResolvedValueOnce({
        text: JSON.stringify({
          ...success,
          weeklyMenu,
          changes: [],
          suggestedPurchases: [],
          unmetConstraints: [],
        }),
      });
      expect(
        (
          await generateSchedule(
            payload,
            vi.fn().mockResolvedValue(new Response("", { status: 429 })),
          )
        ).provider,
      ).toBe("gemini");
    }
    expect(sdk.generate.mock.calls[1][0].config.maxOutputTokens).toBe(4096);
  });
});
