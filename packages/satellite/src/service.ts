import {
  existsSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import {
  gatewaySnapshot,
  maxPromptRequestBytes,
  parseHubOrigin,
  satelliteRequest,
} from "@mux/protocol";
import { createSatelliteApp } from "./index.ts";
import { WebSocket } from "ws";
import { createWebSearch } from "./search-web.ts";
import { createRunReporter } from "./report-run.ts";
import { homedir } from "node:os";

function stateDirectory() {
  return join(
    process.env.MUX_STATE_DIR || join(homedir(), ".mux"),
    "satellite",
  );
}

type Pairing = {
  origin: string;
  id: string;
  token: string;
  project: string;
  model?: string;
  autoProject: boolean;
};

export function readPairing(): Pairing | undefined {
  const file = join(stateDirectory(), "pairing.json");
  return existsSync(file)
    ? (JSON.parse(readFileSync(file, "utf8")) as Pairing)
    : undefined;
}

export function updatePairingOrigin(value: string) {
  const origin = parseHubOrigin(value);
  const pairing = readPairing();
  if (!pairing) throw new Error("Run mux install satellite first.");
  if (origin === pairing.origin) return origin;
  const file = join(stateDirectory(), "pairing.json");
  const temporary = file + "." + crypto.randomUUID();
  try {
    writeFileSync(temporary, JSON.stringify({ ...pairing, origin }), {
      mode: 0o600,
      flag: "wx",
    });
    renameSync(temporary, file);
  } finally {
    rmSync(temporary, { force: true });
  }
  return origin;
}

export async function pair(
  origin: string,
  code: string,
  name: string,
  project: string,
  autoProject: boolean,
  model?: string,
) {
  const response = await fetch(origin + "/api/satellite/pair", {
    method: "POST",
    headers: {
      authorization: "Bearer " + code,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ name }),
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok)
    throw new Error(
      "Pairing failed. Check the Hub URL and use a fresh invite.",
    );
  const { id, token } = await response.json();
  if (
    typeof id !== "string" ||
    !/^[\da-f-]{36}$/.test(id) ||
    typeof token !== "string" ||
    !/^[\w-]{43}$/.test(token)
  )
    throw new Error("Invalid pairing response.");
  writeFileSync(
    join(stateDirectory(), "pairing.json"),
    JSON.stringify({
      id,
      token,
      origin,
      project,
      model,
      autoProject,
    } satisfies Pairing),
    { mode: 0o600, flag: "wx" },
  );
}

export async function serveSatellite(directory: string) {
  const pairing = readPairing();
  if (!pairing) throw new Error("Run mux install satellite first.");
  process.env.MUX_STATE_DIR = directory;
  const { MUX_PI_PROVIDER, MUX_PI_MODEL, MUX_PI_REASONING } = process.env;
  const devModel =
    process.env.MUX_CLI_DEV === "1" && MUX_PI_PROVIDER && MUX_PI_MODEL
      ? `${MUX_PI_PROVIDER}/${MUX_PI_MODEL}${MUX_PI_REASONING ? ":" + MUX_PI_REASONING : ""}`
      : undefined;
  const capacity = Number(process.env.MUX_SATELLITE_RUNNERS ?? "4");
  if (!Number.isSafeInteger(capacity) || capacity < 1)
    throw new Error("MUX_SATELLITE_RUNNERS must be a positive integer.");
  const reporter = createRunReporter(pairing.origin, pairing.token);
  const { app, stopRun } = createSatelliteApp({
    folder: pairing.project,
    model: pairing.model ?? devModel,
    capacity,
    report: reporter.report,
    searchWeb: createWebSearch(pairing.origin, pairing.token),
    stateFile: join(directory, "runs.sqlite"),
    workerState: directory,
  });
  const endpoint = new URL("/api/satellite/connect", pairing.origin);
  endpoint.protocol = endpoint.protocol === "https:" ? "wss:" : "ws:";
  const lifecycle = new AbortController();
  let socket: WebSocket | undefined;
  let connected = false;
  let tail = Promise.resolve();

  async function handle(peer: WebSocket, data: string) {
    const input = satelliteRequest.parse(JSON.parse(data));
    const path = input.path;
    if (
      !/^\/(?:folders(?:\?[^#]*)?|projects|git|workers\/custom|runs(?:\/models|\/[\da-f-]{36}\/(?:control|session|artifacts\/[\da-f-]{36}))?)?$/.test(
        path,
      )
    ) {
      peer.send(JSON.stringify({ id: input.id, status: 404, data: null }));
      return;
    }
    const response = await app.request(path, {
      method: input.body === undefined ? "GET" : "POST",
      headers: input.body && { "Content-Type": "application/json" },
      body: input.body && JSON.stringify(input.body),
    });
    let result: unknown =
      response.status === 204 ? null : await response.json().catch(() => null);
    if (path === "/" && response.ok)
      result = {
        ...gatewaySnapshot.parse(result),
        autoProject: pairing?.autoProject,
      };
    if (peer.readyState === WebSocket.OPEN)
      peer.send(
        JSON.stringify({ id: input.id, status: response.status, data: result }),
      );
  }

  function connect() {
    if (lifecycle.signal.aborted) return;
    const peer = new WebSocket(endpoint, {
      headers: { Authorization: "Bearer " + pairing?.token },
      handshakeTimeout: 8000,
      // Allow a prompt request plus the Hub's socket envelope.
      maxPayload: maxPromptRequestBytes + 1024,
    });
    socket = peer;
    peer.on("open", () => {
      connected = true;
    });
    peer.on("error", () => peer.terminate());
    peer.on("message", (data) => {
      tail = tail
        .then(() => handle(peer, data.toString()))
        .catch(() => peer.close(1008, "Invalid Hub request"));
    });
    peer.once("close", () => {
      connected = false;
      if (lifecycle.signal.aborted) return;
      void delay(1500, undefined, { signal: lifecycle.signal })
        .then(connect)
        .catch(() => undefined);
    });
  }
  connect();

  return {
    status: () =>
      `Satellite ${connected ? "connected to" : "waiting for"} ${pairing.origin} (PID ${process.pid})`,
    async stop() {
      lifecycle.abort();
      socket?.terminate();
      await Promise.race([stopRun(), delay(3500)]);
      await Promise.race([reporter.stop(), delay(800)]);
    },
  };
}
