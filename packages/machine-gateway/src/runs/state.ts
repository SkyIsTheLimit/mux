import { DatabaseSync } from "node:sqlite";
import type { Run, RunRequest } from "@mux/protocol";

import type { PublishedArtifacts } from "./artifacts.ts";

type RunState = {
  runs: Run[];
  waiting?: RunRequest[];
  publications: PublishedArtifacts;
};

export function openRunState(file: string) {
  const db = new DatabaseSync(file);
  db.exec(
    "CREATE TABLE IF NOT EXISTS run_state (id INTEGER PRIMARY KEY, snapshot TEXT NOT NULL)",
  );
  const row = db.prepare("SELECT snapshot FROM run_state WHERE id = 1").get();
  return {
    initial: row ? (JSON.parse(String(row.snapshot)) as RunState) : undefined,
    save(snapshot: RunState) {
      db.prepare("INSERT OR REPLACE INTO run_state VALUES (1, ?)").run(
        JSON.stringify(snapshot),
      );
    },
  };
}
