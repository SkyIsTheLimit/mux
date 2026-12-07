import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { manageProcess } from "./process.ts";
import { startWebProcess } from "./web-process.ts";
import { startLegacyRelay, pickWebPort } from "./legacy-relay.ts";
import { webDirectory } from "./state.ts";

const role = process.argv[2];
const watched = process.argv[3] === "--managed-watch";
try {
  if (role === "hub") {
    await manageProcess(role, async (directory, signal) => {
      process.env.MUX_HUB_STATE = directory;
      const development = process.env.MUX_CLI_DEV === "1";
      process.env.NODE_ENV = development ? "development" : "production";
      const envFile =
        process.env.MUX_ENV_FILE ??
        fileURLToPath(new URL(".env", webDirectory));
      if (existsSync(envFile)) process.loadEnvFile(envFile);
      if (!development) process.env.MUX_STATE_DIR = directory;
      const { startHubProcess } = await import("./hub-process.ts");
      const hub = await startHubProcess(signal);
      const webPort = await pickWebPort();
      const web = await startWebProcess(
        webPort,
        hub.webOrigin,
        hub.origin,
        development,
        signal,
      ).catch(async (error: unknown) => {
        await hub.stop();
        throw error;
      });
      try {
        const relay = await startLegacyRelay(
          hub.webPort,
          webPort,
          hub.satelliteOrigin,
        );
        return {
          status: () =>
            `${development ? "Dev Hub" : "Hub"} running at ${hub.webOrigin} (PID ${process.pid})`,
          connectedSatellites: hub.connectedSatellites,
          exited: Promise.race([hub.exited, web.exited]),
          async stop() {
            await relay.stop();
            await Promise.all([web.stop(), hub.stop()]);
          },
        };
      } catch (error) {
        await Promise.all([web.stop(), hub.stop()]);
        throw error;
      }
    });
  } else if (role === "satellite") {
    const { serveSatellite } = await import("@mux/satellite");
    await manageProcess(role, serveSatellite, watched);
  } else {
    throw new Error("Unknown Mux service.");
  }
  if (!watched) process.send?.({});
} catch (error) {
  const message =
    error instanceof Error ? error.message : "Mux failed to start.";
  console.error(message);
  if (!watched && process.send)
    process.send({ error: message }, () => process.exit(1));
  else process.exit(1);
}
