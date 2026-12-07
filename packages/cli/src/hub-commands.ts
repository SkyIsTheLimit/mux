import type { Command } from "commander";
import { startProcess } from "./process.ts";
import { followHubEvents } from "./hub-events.ts";
import { installSatellite } from "./satellite-commands.ts";
import { openHubState, satelliteEndpoint } from "./hub-state.ts";
import { withPrompt } from "./prompt.ts";

export function registerHubCommands(hub: Command) {
  hub
    .command("events")
    .description("Stream all live Hub events until Ctrl+C")
    .action(followHubEvents);
}

export function registerHubInstall(install: Command, development: boolean) {
  install
    .command("hub")
    .description(
      "Create the Hub owner and initial workspace, then start the Hub",
    )
    .option("--url <origin>", "canonical browser URL")
    .option("--port <port>", "Web BFF HTTP port", "3000")
    .option("--no-start", "initialize without starting the detached Hub")
    .action(async (options: { url?: string; port: string; start: boolean }) => {
      const { readHubSettings, setupHub, seedDevelopmentHub } =
        await openHubState();
      let settings = await readHubSettings();
      const newlyInstalled = !settings;
      if (!settings && development) settings = await seedDevelopmentHub();
      if (!settings) {
        const port = Number(options.port);
        const origin = options.url ?? `http://127.0.0.1:${port}`;
        settings = await withPrompt(async (ask) => {
          const username = await ask("Owner username: ");
          const password = await ask("Owner password: ", true);
          if (password !== (await ask("Confirm password: ", true)))
            throw new Error("Passwords did not match.");
          const name = (await ask("Workspace name [Personal]: ")) || "Personal";
          const description = await ask("Workspace description (optional): ");
          return setupHub({
            username,
            password,
            name,
            description,
            origin,
            port,
          });
        });
      }
      if (options.start) console.log(await startProcess("hub"));
      console.log(settings.origin);

      if (!newlyInstalled || !options.start || !process.stdin.isTTY) return;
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
          (await satelliteEndpoint(settings)).localOrigin,
        );
    });
}
