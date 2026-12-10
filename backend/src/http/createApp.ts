import express from "express";
import cors from "cors";
import { healthRouter } from "./health.routes";
import { finlandRouter } from "../features/finland/finland.routes";
import { contentRouter } from "../features/content/content.routes";
import { companiesRouter } from "../features/companies/companies.routes";
import { topicsRouter } from "../features/topics/topics.routes";
import { suggestionRouter } from "../features/suggestions/suggestion.routes";
import { localContentRouter } from "../features/localContent/localContent.routes";



const allowedOrigins = ["http://localhost:3000", "http://localhost:5174", "http://localhost:5173", "https://start-up-hackathon.vercel.app"].filter(
  (o): o is string => Boolean(o),
);

export function createApp() {
  const app = express();
  // Render's proxy appends the connecting IP to X-Forwarded-For and keeps client-sent entries,
  // so trust exactly 1 hop (right-most entry); `true` would trust a spoofable left-most value (D11).
  app.set("trust proxy", 1);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin)) {
          callback(null, true);
        } else {
          callback(new Error("Not allowed by CORS"));
        }
      },
    }),
  );

  app.use(express.json({ limit: "8mb" }));

  app.use(healthRouter);
  app.use("/api", finlandRouter);
  app.use("/api", contentRouter);
  app.use("/api", companiesRouter);
  app.use("/api", topicsRouter);
  app.use("/api", suggestionRouter);
  app.use("/api", localContentRouter);

  return app;
}
