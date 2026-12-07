import { existsSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { connectedSatellites, processStatus } from "./process.ts";
import { hubNetworkStore } from "./hub-state.ts";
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

  const { readHubNetwork } = await hubNetworkStore();
  const { webUrl, hubUrl } = readHubNetwork(stateDirectory("hub"), hub);
  console.log(`Web: ${webUrl}`);
  console.log(`Hub: ${hubUrl}`);
  console.log("\nSatellites:");

  if (!(await processStatus("hub"))) {
    console.log("None connected (Hub stopped).");
    return;
  }
  const satellites = await connectedSatellites();
  if (satellites === undefined) {
    console.log("Status unavailable.");
  } else if (!satellites.length) {
    console.log("None connected.");
  } else {
    for (const name of satellites)
      console.log(`${name.replace(/\p{Cc}/gu, " ")}: Connected`);
  }
}
