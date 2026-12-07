import { realpathSync, statSync } from "node:fs";
import { homedir, hostname } from "node:os";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import type { Command } from "commander";
import { parseHubOrigin } from "@mux/protocol";
import {
  makeSatelliteInvite,
  openHubState,
  satelliteEndpoint,
} from "./hub-state.ts";
import { privateDirectory, processStatus, startProcess } from "./process.ts";
import { withPrompt } from "./prompt.ts";
import { webDirectory } from "./state.ts";

export async function pairDevelopmentSatellite(
  options: { name?: string; project?: string; model?: string } = {},
) {
  const { pair, readPairing } = await import("@mux/satellite");
  if (readPairing()) return;
  const project = realpathSync(
    options.project || fileURLToPath(new URL("../../", webDirectory)),
  );
  if (!statSync(project).isDirectory())
    throw new Error("Choose an existing project directory.");
  const { readHubSettings } = await openHubState();
  const settings = await readHubSettings();
  if (!settings || !(await processStatus("hub")))
    throw new Error("Start the dev Hub first with pnpm hub:dev.");
  privateDirectory("satellite");
  await pair(
    (await satelliteEndpoint(settings)).localOrigin,
    await makeSatelliteInvite(),
    options.name ?? "Local Dev",
    project,
    true,
    options.model,
  );
}

export function registerSatelliteCommands(satellite: Command) {
  satellite
    .command("set-hub <url>")
    .description(
      "Update the direct URL for this Satellite’s existing Hub pairing",
    )
    .action(async (url: string) => {
      if (await processStatus("satellite"))
        throw new Error(
          "Run mux satellite stop before changing its Hub address.",
        );
      privateDirectory("satellite");
      const { updatePairingOrigin } = await import("@mux/satellite");
      const origin = updatePairingOrigin(url);
      console.log(
        `Hub address set to ${origin}. Run mux satellite start to reconnect.`,
      );
    });
  satellite
    .command("invite")
    .description("Create a one-use Satellite invite on the Hub device")
    .action(async () => {
      const { readHubSettings } = await openHubState();
      const settings = await readHubSettings();
      if (!settings || !(await processStatus("hub")))
        throw new Error("Start the Hub before creating an invite.");
      const code = await makeSatelliteInvite();
      console.log("Open on the destination machine within 30 minutes:");
      const { publicOrigin } = await satelliteEndpoint(settings);
      console.log(settings.origin + "/invite#" + code);
      console.log(
        "Manual setup uses this Hub URL and one-use verification code:",
      );
      console.log(publicOrigin);
      console.log(code);
    });
}

export function registerSatelliteInstall(
  install: Command,
  development: boolean,
) {
  install
    .command("satellite")
    .description(
      "Pair this machine with a Hub and start its detached Satellite",
    )
    .option(
      "--hub <url>",
      "canonical Hub origin, e.g. https://hub.tailnet.ts.net",
    )
    .option("--port <port>", "port when entering a hostname or IP")
    .option("--code <code>", "one-use verification code")
    .option("--name <name>", "machine display name")
    .option("--project <path>", "initial coding project")
    .option("--model <model>", "override the local Pi model")
    .option("--no-start", "pair without starting the detached Satellite")
    .action((options: SatelliteInstallOptions) =>
      installSatellite(options, development),
    );
}

type SatelliteInstallOptions = {
  hub?: string;
  port?: string;
  code?: string;
  name?: string;
  project?: string;
  model?: string;
  start: boolean;
};

export async function installSatellite(
  options: SatelliteInstallOptions,
  development: boolean,
  localHub?: string,
) {
  if (development && !localHub && !options.hub && !options.code)
    await pairDevelopmentSatellite(options);
  const { pair, readPairing } = await import("@mux/satellite");
  const current = readPairing();
  if (current && options.hub && parseHubOrigin(options.hub) !== current.origin)
    throw new Error(
      "Already paired. Use mux satellite set-hub to change the address of the same Hub.",
    );
  if (localHub && !current) {
    privateDirectory("satellite");
    await pair(
      localHub,
      await makeSatelliteInvite(),
      hostname(),
      homedir(),
      false,
    );
  } else if (!current) {
    const approved = await withPrompt(async (ask) => {
      const host = options.hub ?? (await ask("Hub URL, hostname or IP: "));
      const url = new URL(host.includes("://") ? host : "http://" + host);
      if (!host.includes("://") && url.hostname.endsWith(".ts.net"))
        url.protocol = "https:";
      if (options.port) {
        const port = Number(options.port);
        if (!Number.isInteger(port) || port < 1 || port > 65535)
          throw new Error("Choose a port between 1 and 65535.");
        url.port = options.port;
      }
      const origin = parseHubOrigin(url.href);
      const code =
        options.code ?? (await ask("One-use verification code: ", true));
      if (!/^[\w-]{43}$/.test(code))
        throw new Error(
          "Enter the verification code from mux satellite invite.",
        );
      const defaultName = hostname();
      const name =
        options.name ??
        ((await ask(`Machine name [${defaultName}]: `)) || defaultName);
      const project = realpathSync(options.project || homedir());
      if (!statSync(project).isDirectory())
        throw new Error("Choose an existing project directory.");
      console.log(
        `Pair ${name} with ${origin}${options.start ? " and start a detached Satellite" : ""} using this machine’s Pi configuration.`,
      );
      if (!/^y(?:es)?$/i.test(await ask("Continue? [y/N]: "))) return false;
      privateDirectory("satellite");
      await pair(
        origin,
        code,
        name,
        project,
        Boolean(options.project),
        options.model,
      );
      return true;
    });
    if (!approved) return;
  }
  if (!options.start) return;
  let status = await startProcess("satellite");
  for (let i = 0; status.includes("waiting") && i < 20; i += 1) {
    await delay(150);
    status = (await processStatus("satellite")) ?? status;
  }
  console.log(status);
}
