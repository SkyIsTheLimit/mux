import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { privateDirectory } from "./process.ts";
import { webDirectory } from "./state.ts";

export async function openHubState() {
  process.env.MUX_HUB_STATE = privateDirectory("hub");
  process.chdir(fileURLToPath(webDirectory));
  const envFile = process.env.MUX_ENV_FILE ?? ".env";
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const source = new URL("src/server/hub-config.server.ts", webDirectory);
  return import(source.href) as Promise<
    typeof import("../../../apps/web/src/server/hub-config.server.ts")
  >;
}

export async function makeSatelliteInvite() {
  const moduleUrl = new URL(
    "src/server/satellite-pairing.server.ts",
    webDirectory,
  );
  const { createInvite } = (await import(
    moduleUrl.href
  )) as typeof import("../../../apps/web/src/server/satellite-pairing.server.ts");
  return createInvite();
}
