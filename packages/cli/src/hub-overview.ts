import { existsSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { connectedSatellites, processStatus } from "./process.ts";
import { stateDirectory } from "./state.ts";

function installedHub() {
  const file = join(stateDirectory("hub"), "hub.sqlite");
  if (!existsSync(file)) return;
  const db = new DatabaseSync(file, { readOnly: true, timeout: 5000 });
  try {
    if (
      !db
        .prepare(
          "SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'hubs'",
        )
        .get()
    )
      return;
    return db.prepare("SELECT origin, port FROM hubs WHERE id = 1").get() as
      { origin: string; port: number } | undefined;
  } finally {
    db.close();
  }
}

export async function showHubOverview() {
  const hub = installedHub();
  if (!hub) {
    console.log("Hub: not installed on this machine. Run mux install hub.");
    return;
  }

  const running = Boolean(await processStatus("hub"));
  console.log(`Hub: installed (${running ? "running" : "stopped"})`);
  console.log("Web app:");
  const local = `http://127.0.0.1:${hub.port}`;
  const urls = new Set([hub.origin, local]);
  for (const addresses of Object.values(networkInterfaces()))
    for (const address of addresses ?? [])
      if (!address.internal && address.family === "IPv4")
        urls.add(`http://${address.address}:${hub.port}`);
  for (const url of urls) console.log(`  ${url}`);

  if (!running) {
    console.log(
      "Connected Satellites: none (Hub is stopped). Run mux hub start.",
    );
    return;
  }
  const satellites = await connectedSatellites();
  if (satellites === undefined) {
    console.log(
      "Connected Satellites: unavailable. Restart the Hub to update its CLI status.",
    );
  } else if (!satellites.length) {
    console.log("Connected Satellites: none");
  } else {
    console.log("Connected Satellites:");
    for (const name of satellites)
      console.log(`  - ${name.replace(/\p{Cc}/gu, " ")}`);
  }
}
