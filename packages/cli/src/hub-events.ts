import { channel } from "node:diagnostics_channel";
import { request } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import { hubEventsChannel } from "@mux/protocol";
import { stateDirectory } from "./state.ts";

const contentType = "application/x-ndjson";

export function createHubEventStreams() {
  const events = channel(hubEventsChannel);
  const streams = new Set<ServerResponse>();
  return {
    open(response: ServerResponse) {
      response.writeHead(200, { "Content-Type": contentType });
      response.flushHeaders();
      streams.add(response);
      const write = (event: unknown) => {
        if (response.writableEnded || response.destroyed) return;
        // Disconnect a stalled reader rather than buffering indefinitely.
        if (!response.write(JSON.stringify(event) + "\n")) response.destroy();
      };
      events.subscribe(write);
      response.once("close", () => {
        events.unsubscribe(write);
        streams.delete(response);
      });
    },
    close() {
      for (const stream of streams) stream.end();
    },
  };
}

export async function followHubEvents() {
  const response = await new Promise<IncomingMessage>((resolve, reject) => {
    const req = request(
      {
        socketPath: join(stateDirectory("hub"), "control.sock"),
        path: "/events",
        agent: false,
      },
      resolve,
    );
    req.once("error", (error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT" || error.code === "ECONNREFUSED")
        reject(new Error("Hub is stopped. Run mux hub start first."));
      else reject(error);
    });
    req.end();
  });
  if (
    response.statusCode !== 200 ||
    response.headers["content-type"] !== contentType
  ) {
    response.resume();
    throw new Error("This Hub does not support events. Restart it and retry.");
  }
  console.error("Listening for Hub events. Press Ctrl+C to stop.");
  await pipeline(response, process.stdout, { end: false });
}
