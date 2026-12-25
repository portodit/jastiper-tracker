import "dotenv/config";
import app from "./app";
import { logger } from "./lib/logger";
import { readFileSync, existsSync } from "fs";
import { createServer } from "https";
import { createServer as createHttpServer } from "http";
import { resolve } from "path";

const rawPort = process.env["API_PORT"] || process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const sslKey = process.env.SSL_KEY;
const sslCert = process.env.SSL_CERT;
const host = process.env.HOST;

if (sslKey && sslCert && existsSync(resolve(sslKey)) && existsSync(resolve(sslCert))) {
  // HTTPS only
  const httpsServer = createServer({
    key: readFileSync(resolve(sslKey)),
    cert: readFileSync(resolve(sslCert)),
  }, app);
  const onHttpsListening = (err?: Error) => {
    if (err) {
      logger.error({ err }, "Error listening on port (HTTPS)");
      process.exit(1);
    }
    logger.info({ port, host: host ?? "0.0.0.0", protocol: "https" }, "Server listening");
  };
  if (host) {
    httpsServer.listen(port, host, onHttpsListening);
  } else {
    httpsServer.listen(port, onHttpsListening);
  }
  // Also listen on HTTP for bot compatibility
  const httpPort = port + 1;
  createHttpServer(app).listen(httpPort, (err) => {
    if (err) {
      logger.error({ err }, "Error listening on HTTP port");
    } else {
      logger.info({ port: httpPort, protocol: "http" }, "HTTP fallback listening");
    }
  });
} else {
  const onListening = (err?: Error) => {
    if (err) {
      logger.error({ err }, "Error listening on port");
      process.exit(1);
    }
    logger.info({ port, host: host ?? "0.0.0.0", protocol: "http" }, "Server listening");
  };
  if (host) {
    app.listen(port, host, onListening);
  } else {
    app.listen(port, onListening);
  }
}
