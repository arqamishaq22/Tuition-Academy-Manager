import express from "express";
import helmet from "helmet";
import cors from "cors";
import compression from "compression";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import swaggerUi from "swagger-ui-express";
import YAML from "yamljs";
import fs from "fs";
import path from "path";

import env from "./config/env.js";
import routes from "./routes/index.js";
import notFound from "./middleware/notFound.js";
import errorHandler from "./middleware/errorHandler.js";
import { createGlobalRateLimiter } from "./middleware/rateLimiters.js";
import logger from "./utils/logger.js";

// Initialize Express application
const app = express();

/**
 * 1. Security Headers (Helmet)
 */
app.use(helmet());

/**
 * 2. Cross-Origin Resource Sharing (CORS)
 * Allows requests from CLIENT_URL with credentials (cookies / auth headers)
 */
const allowedOrigins = (env.CLIENT_URL || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow non-browser requests or same-origin requests with no Origin header
      if (!origin) return callback(null, true);
      if (allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`CORS origin '${origin}' is not allowed`));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
  })
);

/**
 * 3. HTTP Response Compression (Gzip / Deflate)
 */
app.use(compression());

/**
 * 4. Request Logging (Morgan in dev format)
 */
if (env.NODE_ENV !== "test") {
  app.use(morgan("dev"));
}

/**
 * 5. Body Parsers (JSON & URL-Encoded with 1mb payload limit)
 */
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

/**
 * 6. Cookie Parser
 */
app.use(cookieParser());

/**
 * 7. Global Rate Limiter (sensible dashboard ceiling, while auth routes keep strict limits)
 */
const globalRateMax = Math.max(env.RATE_LIMIT_GLOBAL_MAX || 1500, 1000);
app.use(createGlobalRateLimiter(globalRateMax));

/**
 * 7.5. Serve Static Uploads (Student Photos, Slips, Logos) with Safe Headers
 */
app.use(
  "/uploads",
  (req, res, next) => {
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.setHeader("X-Content-Type-Options", "nosniff");
    next();
  },
  express.static("uploads")
);

/**
 * 8. Interactive OpenAPI / Swagger Documentation
 * Enabled in non-production environments OR when ENABLE_SWAGGER=true
 */
const shouldEnableSwagger = env.NODE_ENV !== "production" || env.ENABLE_SWAGGER;
if (shouldEnableSwagger) {
  const swaggerPath = path.resolve(process.cwd(), "docs/openapi.yaml");
  if (fs.existsSync(swaggerPath)) {
    try {
      const swaggerDocument = YAML.load(swaggerPath);
      app.use(
        "/api/docs",
        swaggerUi.serve,
        swaggerUi.setup(swaggerDocument, {
          customSiteTitle: "Academy Manager API Documentation",
          customCss: ".swagger-ui .topbar { display: none }",
        })
      );
      logger.info("✓ OpenAPI Swagger UI available at /api/docs");
    } catch (err) {
      logger.warn(`Failed to initialize Swagger UI: ${err.message}`);
    }
  }
}

/**
 * 9. Mount Main API Routes under /api/v1
 */
app.use("/api/v1", routes);

/**
 * 10. 404 Catch-All Not Found Middleware
 */
app.use(notFound);

/**
 * 11. Global Centralized Error Handler
 */
app.use(errorHandler);

export default app;

