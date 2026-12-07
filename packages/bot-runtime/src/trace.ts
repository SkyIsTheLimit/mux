import { existsSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { botDirectory } from "./bot-files.ts";

function explainFailure(message: unknown) {
  if (typeof message === "string") {
    if (/api key (?:has )?expired|expired_secret_key/i.test(message))
      return "The model provider API key expired.";
    if (
      /invalid api key|incorrect api key|invalid_api_key|unauthorized/i.test(
        message,
      )
    )
      return "The model provider rejected the credentials.";
    if (/rate limit|rate_limit/i.test(message))
      return "The model provider rate limit was reached.";
    if (/quota/i.test(message))
      return "The model provider quota was exhausted.";
    if (/timeout|timed out/i.test(message)) return "This step timed out.";
  }
  return "This step failed. See the Hub log for details.";
}

function identifier(value: unknown) {
  return typeof value === "string" && /^[a-z\d_./:-]{1,100}$/i.test(value)
    ? value
    : null;
}

export function readBotRunTrace(botId: string, runId: string) {
  const filename = join(botDirectory(botId), "bot.db");
  if (!existsSync(filename)) return [];
  const db = new DatabaseSync(filename, { readOnly: true, timeout: 500 });
  try {
    if (
      !db
        .prepare("SELECT 1 FROM sqlite_schema WHERE name = 'mastra_ai_spans'")
        .get()
    )
      return [];
    const rows = db
      .prepare(
        `
      SELECT spanId, spanType, name, parentSpanId, startedAt, endedAt,
        model, provider,

        CASE WHEN spanType = 'tool_call' THEN entityName END AS tool,
        CASE WHEN json_valid(attributes, 5) THEN json_extract(attributes, '$.success') END AS success,
        error IS NOT NULL AS failed,
        CASE WHEN json_valid(error, 5) THEN json_extract(error, '$.message') END AS errorMessage
      FROM mastra_ai_spans
      WHERE traceId = ? AND runId = ?
      ORDER BY startedAt, rowid
    `,
      )
      .all(runId.replaceAll("-", ""), runId);
    return rows.map((row) => ({
      id: String(row.spanId),
      parentId: typeof row.parentSpanId === "string" ? row.parentSpanId : null,
      type: String(row.spanType),
      name: String(row.name).slice(0, 160),
      startedAt: String(row.startedAt),
      endedAt: typeof row.endedAt === "string" ? row.endedAt : null,
      model: identifier(row.model),
      provider: identifier(row.provider),
      tool: identifier(row.tool),
      error:
        row.failed || row.success === 0
          ? explainFailure(row.errorMessage)
          : null,
    }));
  } finally {
    db.close();
  }
}
