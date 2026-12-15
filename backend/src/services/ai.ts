import { GoogleGenAI } from "@google/genai";
import { env } from "../config/env.js";
import { z } from "zod";
import { insightGenerationSchema } from "../validators/schemas.js";
import { insightsPrompt } from "./prompts.js";
import { ServiceError } from "../utils/errors.js";
export { ServiceError } from "../utils/errors.js";
// All provider attempts share a 30s budget inside the 60s Vercel function.
export const AI_TOTAL_TIMEOUT_MS = 30000;
export const AI_ATTEMPT_TIMEOUT_MS = 14000;
async function requestGroq<T>(
  payload: unknown,
  schema: z.ZodType<T>,
  prompt: string,
  fetcher: typeof fetch = fetch,
  schemaName = "mess_recommendations",
  deadline = Date.now() + AI_TOTAL_TIMEOUT_MS,
  fallbackAvailable = false,
) {
  if (!env.GROQ_API_KEY || !env.GROQ_MODEL)
    throw new ServiceError(
      503,
      "Configure GROQ_API_KEY and GROQ_MODEL on the backend to enable recommendations.",
    );
  const supportsStrictSchema = [
    "openai/gpt-oss-20b",
    "openai/gpt-oss-120b",
  ].includes(env.GROQ_MODEL);
  const responseFormat = supportsStrictSchema
    ? {
        type: "json_schema",
        json_schema: {
          name: schemaName,
          strict: true,
          schema: z.toJSONSchema(schema, { reused: "ref" }),
        },
      }
    : { type: "json_object" };
  for (let attempt = 0; attempt < 2; attempt++) {
    const remaining = deadline - Date.now();
    if (remaining <= 0)
      throw new ServiceError(
        504,
        "Recommendation generation timed out. Please try again.",
      );
    let response: Response;
    try {
      response = await fetcher(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          method: "POST",
          signal: AbortSignal.timeout(
            Math.min(AI_ATTEMPT_TIMEOUT_MS, remaining),
          ),
          headers: {
            Authorization: `Bearer ${env.GROQ_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: env.GROQ_MODEL,
            temperature: 0.3,
            // A complete seven-day response needs more space than a short chat reply.
            max_completion_tokens:
              schemaName === "weekly_mess_schedule" ? 4096 : 3072,
            ...(env.GROQ_MODEL.startsWith("openai/gpt-oss-")
              ? { reasoning_effort: "low", include_reasoning: false }
              : {}),
            response_format: responseFormat,
            messages: [
              {
                role: "system",
                content:
                  prompt +
                  (attempt
                    ? "\nPrevious response failed validation. Follow the required schema exactly, keep explanations concise, and include exactly seven unique weekdays."
                    : ""),
              },
              { role: "user", content: JSON.stringify(payload) },
            ],
          }),
        },
      );
    } catch {
      throw new ProviderFailure(
        504,
        "AI provider timed out or could not be reached. Please try again.",
        "timeout_or_network",
      );
    }
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      // Only inspect known codes. Never send provider messages or failed output
      // to the browser: they can contain request data or credentials.
      const code = body?.error?.code;
      if (
        [
          "content_policy_violation",
          "safety",
          "content_filter",
          "policy_violation",
        ].includes(code)
      )
        throw new SafetyRefusal();
      if (
        response.status === 400 &&
        ["json_validate_failed", "failed_generation"].includes(code)
      ) {
        if (attempt === 0 && !fallbackAvailable) continue;
        throw new ProviderFailure(
          502,
          "Groq could not produce valid recommendation JSON after two attempts. Nothing was saved. Please try again.",
          "invalid_output",
        );
      }
      if (response.status === 401)
        throw new ProviderFailure(
          503,
          "Groq rejected the API key. Update GROQ_API_KEY in your backend environment and restart or redeploy.",
          "credentials",
        );
      if (response.status === 403)
        throw new ProviderFailure(
          503,
          "Groq denied access. Check the API key permissions and model access for your Groq account.",
          "credentials",
        );
      if (
        response.status === 404 ||
        ["model_not_found", "model_decommissioned"].includes(code)
      )
        throw new ProviderFailure(
          503,
          "The configured Groq model is unavailable. Update GROQ_MODEL in your backend environment to an available model and restart or redeploy.",
          "model_unavailable",
        );
      if (response.status === 413 || code === "context_length_exceeded")
        throw new ProviderFailure(
          502,
          "The recommendation data exceeds this Groq model’s request limit. Use a model with a larger context or token allowance.",
          "request_limit",
        );
      if (response.status === 429)
        throw new ProviderFailure(
          429,
          "AI provider rate limit reached. Try again later or check your Groq account token quota.",
          "rate_limit",
        );
      throw new ServiceError(
        502,
        response.status >= 500
          ? "Groq is temporarily unavailable. Please try again shortly."
          : "Groq rejected the recommendation request. Check that GROQ_MODEL supports JSON object responses.",
      );
    }
    try {
      const body = (await response.json()) as any;
      const choice = body.choices?.[0];
      if (
        choice?.message?.refusal ||
        choice?.finish_reason === "content_filter"
      )
        throw new SafetyRefusal();
      return {
        data: schema.parse(JSON.parse(choice?.message?.content)),
        usage: safeUsage(
          body.usage?.prompt_tokens,
          body.usage?.completion_tokens,
        ),
      };
    } catch (error) {
      if (error instanceof SafetyRefusal) throw error;
      if (attempt === 1 || fallbackAvailable)
        throw new ProviderFailure(
          502,
          "AI returned an invalid response twice. Nothing was saved.",
          "invalid_output",
        );
    }
  }
  throw new ServiceError(502, "Recommendation generation failed.");
}

export type AIProvider = "groq" | "gemini";
export interface AIGenerationResult<T> {
  data: T;
  provider: AIProvider;
  model: string;
}
class ProviderFailure extends ServiceError {
  constructor(
    status: number,
    message: string,
    public reason: string,
  ) {
    super(status, message);
  }
}
class SafetyRefusal extends ServiceError {
  constructor() {
    super(
      422,
      "AI could not complete this request because of safety restrictions. Please revise your instructions.",
    );
  }
}
function safeUsage(input: unknown, output: unknown) {
  return {
    inputTokens:
      typeof input === "number" && Number.isFinite(input) ? input : undefined,
    outputTokens:
      typeof output === "number" && Number.isFinite(output)
        ? output
        : undefined,
  };
}
function category(error: unknown) {
  if (error instanceof SafetyRefusal) return "safety";
  if (error instanceof ProviderFailure) return error.reason;
  const status =
    error instanceof ServiceError
      ? error.status
      : (error as { status?: number })?.status;
  if (
    error instanceof TypeError ||
    (error instanceof Error &&
      ["AbortError", "TimeoutError"].includes(error.name))
  )
    return "timeout_or_network";
  if (status === 429) return "rate_limit";
  if (status === 504) return "timeout_or_network";
  if (error instanceof z.ZodError || error instanceof SyntaxError)
    return "invalid_output";
  if (status === 401 || status === 403) return "credentials";
  if (status === 404) return "model_unavailable";
  return "provider_failure";
}
const unavailable =
  "AI services are temporarily unavailable. Please try again later.";
// One deadline covers network requests, body decoding, local validation and fallback.
export async function requestStructuredAI<T>(
  payload: unknown,
  schema: z.ZodType<T>,
  prompt: string,
  fetcher: typeof fetch = fetch,
  schemaName = "mess_recommendations",
): Promise<AIGenerationResult<T>> {
  const deadline = Date.now() + AI_TOTAL_TIMEOUT_MS;
  // Fail application serialization/schema errors before attempting any provider.
  const userPrompt = JSON.stringify(payload);
  const jsonSchema = z.toJSONSchema(schema, { reused: "ref" });
  const providers: AIProvider[] = [];
  if (env.GROQ_API_KEY && env.GROQ_MODEL) providers.push("groq");
  if (env.GEMINI_API_KEY && env.GEMINI_MODEL) providers.push("gemini");
  if (!providers.length)
    throw new ServiceError(
      503,
      "Configure GROQ_API_KEY and GROQ_MODEL, or GEMINI_API_KEY and GEMINI_MODEL on the backend to enable recommendations.",
    );
  let lastError: unknown;
  for (const [index, provider] of providers.entries()) {
    const remaining = deadline - Date.now();
    if (remaining < 1000)
      throw new ProviderFailure(504, unavailable, "timeout_or_network");
    const started = Date.now();
    const model = provider === "groq" ? env.GROQ_MODEL : env.GEMINI_MODEL;
    const log = {
      operation:
        schemaName === "weekly_mess_schedule" ? "schedule" : "insights",
      provider,
      model: /^[a-zA-Z0-9._/-]{1,100}$/.test(model)
        ? model
        : "invalid_model_id",
      fallback: index > 0,
    };
    const controller = new AbortController();
    // Groq's own requests are capped at 14s; its JSON-only repair retry is
    // retained only without a fallback. The outer cap also bounds response bodies.
    const timeout =
      provider === "groq" && providers.length > 1
        ? AI_ATTEMPT_TIMEOUT_MS
        : provider === "gemini"
          ? Math.min(15000, remaining - 500)
          : remaining - 500;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const work = async () => {
        if (provider === "groq")
          return requestGroq(
            payload,
            schema,
            prompt,
            (url, init) =>
              fetcher(url, {
                ...init,
                signal: AbortSignal.any([
                  init?.signal ?? controller.signal,
                  controller.signal,
                ]),
              }),
            schemaName,
            deadline,
            providers.includes("gemini"),
          );
        const client = new GoogleGenAI({
          apiKey: env.GEMINI_API_KEY,
          httpOptions: { timeout, retryOptions: { attempts: 1 } },
        });
        const result = await client.models.generateContent({
          model,
          contents: userPrompt,
          config: {
            systemInstruction: prompt,
            temperature: 0.3,
            maxOutputTokens:
              schemaName === "weekly_mess_schedule" ? 4096 : 3072,
            responseMimeType: "application/json",
            responseJsonSchema: jsonSchema,
            abortSignal: controller.signal,
          },
        });
        if (
          result.promptFeedback?.blockReason ||
          result.candidates?.some((c) =>
            [
              "SAFETY",
              "BLOCKLIST",
              "PROHIBITED_CONTENT",
              "SPII",
              "RECITATION",
              "IMAGE_SAFETY",
            ].includes(c.finishReason ?? ""),
          )
        )
          throw new SafetyRefusal();
        return {
          data: schema.parse(JSON.parse(result.text ?? "")),
          usage: safeUsage(
            result.usageMetadata?.promptTokenCount,
            result.usageMetadata?.candidatesTokenCount,
          ),
        };
      };
      const output = await Promise.race([
        work(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            controller.abort();
            reject(new ProviderFailure(504, unavailable, "timeout_or_network"));
          }, timeout);
        }),
      ]);
      if (Date.now() >= deadline)
        throw new ProviderFailure(504, unavailable, "timeout_or_network");
      console.info(
        "[AI]",
        JSON.stringify({
          ...log,
          status: "success",
          durationMs: Date.now() - started,
          finalProvider: provider,
          ...output.usage,
        }),
      );
      return { data: output.data, provider, model };
    } catch (error) {
      lastError = error;
      console.info(
        "[AI]",
        JSON.stringify({
          ...log,
          status: "failed",
          durationMs: Date.now() - started,
          reason: category(error),
        }),
      );
      if (error instanceof SafetyRefusal) throw error;
    } finally {
      if (timer) clearTimeout(timer);
      controller.abort();
    }
  }
  // Keep existing actionable diagnostics when Groq is the only configured service.
  if (
    providers.length === 1 &&
    providers[0] === "groq" &&
    lastError instanceof ServiceError
  )
    throw lastError;
  throw new ServiceError(503, unavailable);
}
export async function generateAI(
  payload: unknown,
  fetcher: typeof fetch = fetch,
) {
  const { data, provider, model } = await requestStructuredAI(
    payload,
    insightGenerationSchema,
    insightsPrompt(),
    fetcher,
  );
  return { ...data, provider, model };
}
