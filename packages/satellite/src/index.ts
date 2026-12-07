import { Hono } from "hono";
import type { Run, WebSearch } from "@mux/protocol";
import { startPi } from "@mux/coding-worker";
import { discoverWorktrees } from "./projects/worktrees.ts";
import { projectRoutes } from "./projects/routes.ts";
import { createProjects } from "./projects/service.ts";
import { runRoutes } from "./runs/routes.ts";
import { createRuns } from "./runs/service.ts";
import { workerRoutes } from "./workers/routes.ts";
import { openRunState } from "./runs/state.ts";

type SatelliteOptions = {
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

export function createSatelliteApp({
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
}: SatelliteOptions) {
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
