import type { Command } from "commander";
import type { HubNetworkOptions } from "../../hub/src/hub-network.ts";
import { privateDirectory, processStatus, startProcess } from "./process.ts";
import { followHubEvents } from "./hub-events.ts";
import { installSatellite } from "./satellite-commands.ts";
import { hubNetworkStore, openHubState } from "./hub-state.ts";
import { showHubOverview } from "./hub-overview.ts";
import { withPrompt } from "./prompt.ts";

function networkOptions(command: Command) {
  return command
    .option("--web-url <url>", "URL people use to open Mux")
    .option("--web-port <port>", "local Web BFF port")
    .option("--hub-url <url>", "direct URL Satellites use to connect")
    .option("--hub-port <port>", "local Hub port for Satellite traffic");
}

function hasNetworkOptions(options: HubNetworkOptions) {
  return Object.values(options).some((value) => value !== undefined);
}

export function registerHubCommands(hub: Command) {
  hub
    .command("events")
    .description("Stream all live Hub events until Ctrl+C")
    .action(followHubEvents);

  networkOptions(hub.command("configure"))
    .description("Save Web and Hub addresses for the next start")
    .action(async (options: HubNetworkOptions) => {
      const { readHubSettings } = await openHubState();
      const settings = await readHubSettings();
      if (!settings) throw new Error("Run mux install hub first.");
      if (hasNetworkOptions(options)) {
        if (await processStatus("hub"))
          throw new Error("Run mux hub stop before changing addresses.");
        const { resolveHubNetwork, saveHubNetwork } = await hubNetworkStore();
        saveHubNetwork(
          privateDirectory("hub"),
          resolveHubNetwork(options, settings.network),
        );
      }
      await showHubOverview();
    });
}

export function registerHubInstall(install: Command, development: boolean) {
  networkOptions(install.command("hub"))
    .description(
      "Create the Hub owner and initial workspace, then start the Hub",
    )
    .option("--url <origin>", "alias for --web-url")
    .option("--port <port>", "alias for --web-port")
    .option("--no-start", "initialize without starting the detached Hub")
    .action(
      async (
        options: HubNetworkOptions & {
          url?: string;
          port?: string;
          start: boolean;
        },
      ) => {
        const { readHubSettings, setupHub, seedDevelopmentHub } =
          await openHubState();
        const { resolveHubNetwork, saveHubNetwork } = await hubNetworkStore();
        const changes = {
          webUrl: options.webUrl ?? options.url,
          webPort: options.webPort ?? options.port,
          hubUrl: options.hubUrl,
          hubPort: options.hubPort,
        };
        const installed = await readHubSettings();
        if (
          installed &&
          hasNetworkOptions(changes) &&
          (await processStatus("hub"))
        )
          throw new Error("Run mux hub stop before changing addresses.");
        const network = resolveHubNetwork(
          changes,
          installed?.network,
          development ? 5173 : 3000,
        );

        if (!installed) {
          if (development) await seedDevelopmentHub();
          else
            await withPrompt(async (ask) => {
              const username = await ask("Owner username: ");
              const password = await ask("Owner password: ", true);
              if (password !== (await ask("Confirm password: ", true)))
                throw new Error("Passwords did not match.");
              const name =
                (await ask("Workspace name [Personal]: ")) || "Personal";
              const description = await ask(
                "Workspace description (optional): ",
              );
              return setupHub({
                username,
                password,
                name,
                description,
                origin: network.webUrl,
                port: network.webPort,
              });
            });
        }
        if (!installed || hasNetworkOptions(changes))
          saveHubNetwork(privateDirectory("hub"), network);
        if (options.start) console.log(await startProcess("hub"));
        await showHubOverview();

        if (installed || !options.start || !process.stdin.isTTY) return;
        const { readPairing } = await import("@mux/satellite");
        if (readPairing()) return;
        const approved = await withPrompt(async (ask) =>
          /^y(?:es)?$/i.test(
            await ask("Install a Satellite on this computer? [y/N]: "),
          ),
        );
        if (approved)
          await installSatellite(
            { start: true },
            development,
            `http://127.0.0.1:${network.hubPort}`,
          );
      },
    );
}
