#!/usr/bin/env node
import { Command } from "commander";
import { registerPluginCommands } from "./plugin-commands.ts";
import { showHubOverview } from "./hub-overview.ts";
import { registerHubCommands, registerHubInstall } from "./hub-commands.ts";
import {
  pairDevelopmentSatellite,
  registerSatelliteCommands,
  registerSatelliteInstall,
} from "./satellite-commands.ts";
import {
  processStatus,
  restartProcess,
  startProcess,
  stopProcess,
} from "./process.ts";

const program = new Command().name("mux").action(showHubOverview);
const install = program
  .command("install")
  .description("Set up Mux on this machine");
const hub = program
  .command("hub")
  .description("Host the workspace and dispatch coding runs");
const satellite = program
  .command("satellite")
  .description("Run Pi tasks on this machine");

const development = process.env.MUX_CLI_DEV === "1";

registerPluginCommands(program);
registerHubCommands(hub);
registerSatelliteCommands(satellite);
registerHubInstall(install, development);
registerSatelliteInstall(install, development);

for (const [role, command] of [
  ["hub", hub],
  ["satellite", satellite],
] as const) {
  command
    .command("start")
    .description("Start the detached service")
    .action(async () => {
      if (development && role === "satellite") await pairDevelopmentSatellite();
      console.log(await startProcess(role));
    });
  command
    .command("restart")
    .description("Stop and start the detached service")
    .action(async () => console.log(await restartProcess(role)));
  command
    .command("status")
    .description("Show the detached service status")
    .action(async () =>
      console.log(
        (await processStatus(role)) ?? `${command.name()} is stopped.`,
      ),
    );
  command
    .command("stop")
    .description("Stop the detached service")
    .action(async () =>
      console.log((await stopProcess(role)) ?? `${command.name()} is stopped.`),
    );
}

try {
  await program.parseAsync();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Mux command failed.");
  process.exitCode = 1;
}
