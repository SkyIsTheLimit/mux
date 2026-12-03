#!/usr/bin/env node
import { Command } from "commander";
import { registerHubCommands } from "./hub-commands.ts";
import {
  pairDevelopmentSatellite,
  registerSatelliteCommands,
} from "./satellite-commands.ts";
import { processStatus, startProcess, stopProcess } from "./process.ts";

const program = new Command().name("mux");
const hub = program
  .command("hub")
  .description("Host the workspace and dispatch coding runs");
const satellite = program
  .command("satellite")
  .description("Run Pi tasks on this machine");

const development = process.env.MUX_CLI_DEV === "1";

registerHubCommands(hub, development);
registerSatelliteCommands(satellite, development);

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
