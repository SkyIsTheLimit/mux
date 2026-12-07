import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { revokePluginToolGrant, writePluginToolGrant } from "@mux/plugins/grants";
import { installedPlugins } from "./plugins/installed.ts";
import { bindMcpTools } from "./plugins/mcp-tools.ts";

test("only an explicitly granted, valid tool call reaches the configured MCP server", async (t) => {
  const state = await mkdtemp(join(tmpdir(), "mux-mcp-"));
  const previous = process.env.MUX_STATE_DIR;
  process.env.MUX_STATE_DIR = state;
  t.after(async () => {
    if (previous === undefined) delete process.env.MUX_STATE_DIR;
    else process.env.MUX_STATE_DIR = previous;
    await rm(state, { recursive: true, force: true });
  });
  const calls: unknown[] = [];
  const server = createServer(async (req, res) => {
    if (req.method !== "POST") {
      res.writeHead(405).end();
      return;
    }
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk);
    const rpc = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (rpc.id === undefined) {
      res.writeHead(202).end();
      return;
    }
    let result: unknown;
    if (rpc.method === "initialize") {
      result = {
        protocolVersion: rpc.params.protocolVersion,
        capabilities: { tools: {} },
        serverInfo: { name: "calendar", version: "1" },
      };
    } else {
      calls.push(rpc.params);
      result = { content: [{ type: "text", text: "No appointments today." }] };
    }
    res.writeHead(200, { "Content-Type": "application/json" })
      .end(JSON.stringify({ jsonrpc: "2.0", id: rpc.id, result }));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => { server.closeAllConnections(); server.close(); });
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const manifest = {
    specVersion: 1,
    id: "calendar",
    name: "Calendar",
    mcp: { url: `http://127.0.0.1:${address.port}/mcp` },
    tools: {
      listEvents: {
        access: "read", description: "List appointments.",
        inputSchema: {
          type: "object",
          properties: { date: { type: "string" } },
          required: ["date"],
          additionalProperties: false,
        },
      },
    },
  };
  const root = join(state, "plugins");
  await mkdir(join(root, "calendar"), { recursive: true });
  await writeFile(join(root, "calendar", "plugin.json"), JSON.stringify(manifest));
  const plugins = await installedPlugins();
  assert.equal(plugins.length, 1);
  const botId = crypto.randomUUID();
  const signal = AbortSignal.timeout(10_000);
  const bind = (id = botId) => bindMcpTools(plugins, id, signal, (operation) => operation());
  assert.deepEqual(await bind(), []);
  await assert.rejects(writePluginToolGrant(root, botId, plugins[0], "listEvents", "write"), /read access/);
  await writePluginToolGrant(root, botId, plugins[0], "listEvents", "read");
  const [tool] = await bind();
  assert.ok(tool);
  assert.deepEqual(await bind(crypto.randomUUID()), []);
  assert.deepEqual(await tool.execute({ date: 0 }), { error: "Invalid plugin tool arguments." });
  assert.equal(calls.length, 0);
  assert.deepEqual(await tool.execute({ date: "today" }), { content: [{ type: "text", text: "No appointments today." }] });
  assert.deepEqual(calls, [{ name: "listEvents", arguments: { date: "today" } }]);
  await revokePluginToolGrant(root, botId, plugins[0], "listEvents");
  assert.deepEqual(await tool.execute({ date: "today" }), { error: "The plugin tool is no longer granted." });
  assert.equal(calls.length, 1);
});
