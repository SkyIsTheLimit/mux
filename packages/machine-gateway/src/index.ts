import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import {
  lstatSync,
  mkdirSync,
  realpathSync,
  rmdirSync,
  statSync,
} from "node:fs";
import { getRequestListener, serve } from "@hono/node-server";
import { Hono } from "hono";
import type { Run, WebSearch } from "@mux/protocol";
import { pairedGatewayDirectory, pairedGatewayRoot } from "@mux/protocol";
import { startPi } from "@mux/coding-worker";
import { discoverWorktrees } from "./projects/worktrees.ts";
import { projectRoutes } from "./projects/routes.ts";
import { createProjects } from "./projects/service.ts";
import { runRoutes } from "./runs/routes.ts";
import { createRuns } from "./runs/service.ts";
import { workerRoutes } from "./workers/routes.ts";
import { openRunState } from "./runs/state.ts";

type GatewayOptions = {
  folder: string;
  port?: number;
  model?: string;
  publishKey?: string;
  stateFile?: string;
  workerState?: string;
  capacity?: number;
  report?: (run: Run) => void;
  searchWeb?: WebSearch;
  start?: typeof startPi;
  discover?: typeof discoverWorktrees;
};

function prepareGateway({
  folder,
  port,
  model,
  publishKey,
  stateFile,
  workerState,
  capacity,
  report,
  searchWeb,
  start = startPi,
  discover = discoverWorktrees,
}: GatewayOptions) {
  const projects = createProjects(folder, discover);
  const runs = createRuns({
    start,
    includesWorktree: projects.includesWorktree,
    model,
    port,
    publishKey,
    capacity,
    report,
    searchWeb,
    storage: stateFile ? openRunState(stateFile) : undefined,
  });
  const app = new Hono();
  app.use("*", async (c, next) => {
    if (
      c.req.method === "POST" &&
      c.req.header("Content-Type")?.split(";")[0]?.trim() !== "application/json"
    ) {
      return c.json({ error: "Send a JSON request." }, 415);
    }
    await next();
  });
  if (workerState) app.route("/", workerRoutes(workerState));
  return {
    app: app
      .route("/", projectRoutes(projects, runs.read))
      .route("/runs", runRoutes(runs, model)),
    stopRun: runs.stop,
  };
}

export const createSatelliteApp = prepareGateway;

export function createGateway(options: GatewayOptions) {
  return prepareGateway(options).app;
}

export function startGateway({
  project,
  port,
  model,
  instanceId,
}: {
  project: string;
  port: number;
  model?: string;
  instanceId?: string;
}) {
  const path = resolve(project);
  if (!statSync(path, { throwIfNoEntry: false })?.isDirectory())
    throw new Error(`Choose an existing project directory: ${path}`);
  const folder = realpathSync(path);
  const publishKey = instanceId ? randomUUID() : undefined;
  const { app, stopRun } = prepareGateway({ folder, model, port, publishKey });
  const server = serve({
    fetch: publishKey
      ? (request) => {
          const url = new URL(request.url);
          if (
            request.method === "POST" &&
            /^\/runs\/[0-9a-f-]{36}\/artifacts$/.test(url.pathname) &&
            url.searchParams.get("key") === publishKey
          )
            return app.fetch(request);
          return new Response(null, { status: 404 });
        }
      : app.fetch,
    port,
    hostname: "127.0.0.1",
  });
  const listening = once(server, "listening");
  let closePairing = async () => {};
  const ready = (async () => {
    await listening;
    if (!instanceId) return;
    const uid = process.getuid?.();
    if (uid === undefined)
      throw new Error("Mux gateway pairing requires Unix.");
    const root = pairedGatewayRoot(uid);
    mkdirSync(root, { recursive: true, mode: 0o700 });
    const info = lstatSync(root);
    if (!info.isDirectory() || info.uid !== uid || (info.mode & 0o077) !== 0)
      throw new Error(`Mux needs a private pairing directory at ${root}.`);
    const directory = pairedGatewayDirectory(uid, port, instanceId);
    mkdirSync(directory, { mode: 0o700 });
    const socket = createServer(getRequestListener(app.fetch)).listen(
      directory + "/gateway.sock",
    );
    await once(socket, "listening");
    closePairing = () =>
      new Promise<void>((resolve) => {
        socket.close(() => {
          rmdirSync(directory);
          resolve();
        });
        socket.closeAllConnections();
      });
  })();
  // Direct callers may observe the HTTP server's events instead of awaiting ready.
  void ready.catch(() => undefined);
  return Object.assign(server, {
    ready,
    stopRun,
    closePairing: () => closePairing(),
  });
}
