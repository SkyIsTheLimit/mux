import { join } from "node:path";
import { homedir } from "node:os";
import { serveSatellite } from "./service.ts";

const directory = join(process.env.MUX_STATE_DIR || join(homedir(), ".mux"), "satellite");
const service = await serveSatellite(directory);
console.log(service.status());
let stopping: Promise<void> | undefined;
const stop = () => {
  stopping ??= service.stop().finally(() => process.exit(0));
};
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
