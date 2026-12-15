import { describe, expect, it, vi } from "vitest";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import {
  scheduleGenerationSchema,
  insightGenerationSchema,
} from "../validators/schemas.js";
// Exercise the installed official SDK's real JSON-schema request serialization
// with a local transport; never use a real key or make a network call.
describe("official Gemini SDK compatibility", () => {
  it.each([scheduleGenerationSchema, insightGenerationSchema])(
    "serializes an existing application schema",
    async (schema) => {
      const transport = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  role: "model",
                  parts: [{ text: '{"summary":"Synthetic"}' }],
                },
                finishReason: "STOP",
              },
            ],
            usageMetadata: { promptTokenCount: 3, candidatesTokenCount: 4 },
          }),
          { headers: { "content-type": "application/json" } },
        ),
      );
      const client = new GoogleGenAI({
        apiKey: "synthetic-key",
        httpOptions: {
          fetch: transport,
          timeout: 1000,
          retryOptions: { attempts: 1 },
        },
      });
      const result = await client.models.generateContent({
        model: "gemini-3.5-flash-lite",
        contents: "synthetic context",
        config: {
          systemInstruction: "synthetic system",
          responseMimeType: "application/json",
          responseJsonSchema: z.toJSONSchema(schema, { reused: "ref" }),
          maxOutputTokens: 4096,
          abortSignal: new AbortController().signal,
        },
      });
      expect(result.text).toBe('{"summary":"Synthetic"}');
      expect(result.usageMetadata?.promptTokenCount).toBe(3);
      expect(transport).toHaveBeenCalledTimes(1);
      const body = JSON.parse(transport.mock.calls[0][1].body);
      expect(body.generationConfig.responseMimeType).toBe("application/json");
      expect(body.generationConfig.responseJsonSchema.required).toContain(
        "weeklyMenu",
      );
      expect(body.systemInstruction.parts[0].text).toBe("synthetic system");
    },
  );
  it("does not automatically retry a Gemini quota failure", async () => {
    const transport = vi
      .fn()
      .mockImplementation(
        async () =>
          new Response(
            JSON.stringify({
              error: {
                code: 429,
                message: "synthetic quota",
                status: "RESOURCE_EXHAUSTED",
              },
            }),
            { status: 429 },
          ),
      );
    const client = new GoogleGenAI({
      apiKey: "synthetic-key",
      httpOptions: { fetch: transport, retryOptions: { attempts: 1 } },
    });
    await expect(
      client.models.generateContent({
        model: "gemini-3.5-flash-lite",
        contents: "synthetic",
      }),
    ).rejects.toThrow();
    expect(transport).toHaveBeenCalledTimes(1);
  });
});
