import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { publicPlatformScript } from "./publicConfig";
import { appRouter } from "../routers";
import { registerRestV1Routes } from "../restV1";
import { registerSeoRoutes } from "../seo";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";

async function startServer() {
  const app = express();
  const server = createServer(app);
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  // CSRF / Origin protection for cookie-authenticated mutations (preserves HTTPS iframe same-origin requests)
  app.use(["/api/v1", "/api/trpc"], (req, res, next) => {
    if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
      return next();
    }
    const hasCookie = Boolean(req.headers.cookie);
    const contentType = String(req.headers["content-type"] || "").toLowerCase();
    if (
      hasCookie &&
      (contentType.includes("application/x-www-form-urlencoded") ||
        contentType.includes("text/plain"))
    ) {
      return res.status(403).json({ error: "Cross-site form mutations are not permitted" });
    }
    const origin = req.headers.origin;
    if (hasCookie && origin) {
      try {
        const originHost = new URL(origin).host.toLowerCase();
        const expectedHost = String(
          req.headers["x-forwarded-host"] || req.headers.host || ""
        )
          .split(",")[0]
          .trim()
          .toLowerCase();
        if (expectedHost && originHost !== expectedHost) {
          return res.status(403).json({ error: "Cross-origin mutation rejected" });
        }
      } catch {
        return res.status(403).json({ error: "Invalid Origin header" });
      }
    }
    return next();
  });

  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/platform/config.js", (_req, res) => {
    res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript());
  });
  registerOAuthRoutes(app);
  registerRestV1Routes(app);
  registerSeoRoutes(app);
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const port = Number(process.env.PORT || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
  server.on("error", error => { console.error("Server failed:", error.message); process.exit(1); });
  server.listen(port, "0.0.0.0", () => console.log(`Server listening on port ${port}`));
}

startServer().catch(error => { console.error(error); process.exit(1); });
