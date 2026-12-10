// Vercel's default .ts function runtime is Node.js (not Edge).
// Express receives the original /api/... URL, including its query string.
export { default } from "../backend/src/app.js";
