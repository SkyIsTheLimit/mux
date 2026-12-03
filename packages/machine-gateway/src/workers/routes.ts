import { newCustomWorker } from "@mux/protocol";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { createWorkerStore } from "./store.ts";

export function workerRoutes(directory: string) {
  const store = createWorkerStore(directory);
  return new Hono()
    .get("/workers/custom", async (c) => c.json(await store.list()))
    .post("/workers/custom", bodyLimit({ maxSize: 100_000 }), async (c) => {
      const input = newCustomWorker.safeParse(
        await c.req.json().catch(() => null),
      );
      if (!input.success)
        return c.json({ error: "Enter a valid worker definition." }, 400);
      const saved = await store.create(input.data);
      return saved
        ? c.json(saved, 201)
        : c.json(
            { error: "This worker already exists with different contents." },
            409,
          );
    });
}
