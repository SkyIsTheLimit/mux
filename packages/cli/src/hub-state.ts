import { existsSync } from "node:fs";
import { privateDirectory } from "./process.ts";
import { webDirectory } from "./state.ts";

export async function openHubState() {
  process.env.MUX_HUB_STATE = privateDirectory("hub");
  const envFile = process.env.MUX_ENV_FILE ?? new URL(".env", webDirectory);
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const source = new URL("../../hub/src/hub-config.server.ts", import.meta.url);
  return import(source.href) as Promise<
    typeof import("../../hub/src/hub-config.server.ts")
  >;
}

export async function makeSatelliteInvite() {
  const moduleUrl = new URL(
    "../../hub/src/satellite-pairing.server.ts",
    import.meta.url,
  );
  const { createInvite } = (await import(
    moduleUrl.href
  )) as typeof import("../../hub/src/satellite-pairing.server.ts");
  return createInvite();
}

export async function satelliteEndpoint(settings: {
  port: number;
  origin: string;
}) {
  const source = new URL("../../hub/src/hub-listener.ts", import.meta.url);
  const { hubListener } = (await import(
    source.href
  )) as typeof import("../../hub/src/hub-listener.ts");
  return hubListener(settings);
}
