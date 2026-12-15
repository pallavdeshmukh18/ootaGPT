import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { z } from "zod";
// Vercel reads its server-side process.env directly; tests never load real secrets.
if (
  !process.env.VERCEL &&
  process.env.NODE_ENV !== "production" &&
  process.env.NODE_ENV !== "test"
) {
  dotenv.config({
    path: [
      fileURLToPath(new URL("../../../.env", import.meta.url)),
      fileURLToPath(new URL("../../.env", import.meta.url)),
      resolve(process.cwd(), ".env"),
    ],
  });
}
export const env = z
  .object({
    PORT: z.coerce.number().int().positive().default(5000),
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    // Validate presence when connecting so cold imports and frontend builds need no DB.
    MONGODB_URI: z.string().default(""),
    FRONTEND_URL: z.preprocess(
      (v) => (v === "" ? undefined : v),
      z.string().url().optional(),
    ),
    GROQ_API_KEY: z.string().default(""),
    GROQ_MODEL: z.string().default(""),
    GEMINI_API_KEY: z.string().trim().default(""),
    GEMINI_MODEL: z.string().trim().default(""),
    FOOD_QUANTITY_BUFFER_PERCENT: z.coerce.number().min(0).max(50).default(5),
  })
  .parse(process.env);
