import mongoose from "mongoose";
import { env } from "./config/env.js";
import app from "./app.js";
import { connectDatabase } from "./config/database.js";
try {
  await connectDatabase();
  const server = app.listen(env.PORT, () =>
    console.log(`OotaGPT API listening on port ${env.PORT}`),
  );
  server.on("error", () => {
    console.error(
      `Unable to listen on port ${env.PORT}. Set PORT to an available port and restart npm run dev (the Vite proxy reads PORT).`,
    );
    void mongoose.disconnect().then(() => process.exit(1));
  });
  const stop = () => {
    server.close(() => {
      void mongoose.disconnect().then(() => process.exit(0));
    });
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
} catch {
  console.error(
    "Could not connect to MongoDB. Check MONGODB_URI and database availability.",
  );
  process.exit(1);
}
