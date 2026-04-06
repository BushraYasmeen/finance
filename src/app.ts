import express from "express";
import cors from "cors";
import { authRouter } from "./routes/auth.js";
import { entriesRouter } from "./routes/entries.js";
import { analyticsRouter } from "./routes/analytics.js";
import { usersRouter } from "./routes/users.js";
import { authMiddleware } from "./middleware/auth.js";

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get("/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.use("/api/auth", authRouter);
  app.use("/api/entries", authMiddleware, entriesRouter);
  app.use("/api/analytics", authMiddleware, analyticsRouter);
  app.use("/api/users", authMiddleware, usersRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  app.use(
    (
      err: Error,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      console.error(err);
      res.status(500).json({ error: "Internal server error" });
    }
  );

  return app;
}
