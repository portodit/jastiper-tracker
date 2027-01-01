import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import path from "path";
import { fileURLToPath } from "url";
import router from "./routes";
import { logger } from "./lib/logger";
import { officerScope } from "./middleware/officer-scope";
import { bumpDataVersion } from "./lib/data-version";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..", "..", "..");
const publicDir = path.resolve(rootDir, "artifacts", "jastiper-calendar", "dist", "public");

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// API routes first — must not be intercepted by static middleware
// officerScope harus lebih dulu: ia memfilter endpoint per role sebelum handler jalan
app.use("/api", officerScope);

// Setiap penulisan menaikkan versi data. Client yang sedang membuka halaman
// akan melihat versinya berubah lalu memuat ulang datanya sendiri, jadi data
// baru dari perangkat lain atau bot langsung terlihat tanpa refresh manual.
app.use("/api", (req, res, next) => {
  if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method) && !req.path.startsWith("/auth")) {
    res.on("finish", () => {
      if (res.statusCode < 400) bumpDataVersion();
    });
  }
  next();
});

app.use("/api", router);

// Serve uploaded files
app.use("/uploads", express.static(path.resolve(rootDir, "uploads")));

// Serve static frontend files
app.use(express.static(publicDir));

// SPA fallback — serve index.html for non-API routes (client-side routing)
app.use((req, res) => {
  res.sendFile(path.join(publicDir, "index.html"));
});

export default app;
