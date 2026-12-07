import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

export async function callMcpTool(endpoint: string, name: string, input: Record<string, unknown>, runSignal: AbortSignal) {
  const signal = AbortSignal.any([runSignal, AbortSignal.timeout(15_000)]);
  const client = new Client({ name: "mux", version: "1" });
  const transport = new StreamableHTTPClientTransport(new URL(endpoint), {
    fetch: (url, init) => fetch(url, {
      ...init,
      redirect: "error",
      signal: init?.signal ? AbortSignal.any([signal, init.signal]) : signal,
    }),
  });
  try {
    await client.connect(transport);
    const result = await client.callTool({ name, arguments: input }, undefined, { signal });
    if (result.isError) return { error: "The plugin server reported an error." };
    const json = JSON.stringify(result);
    return Buffer.byteLength(json) <= 65_536 ? result : { error: "Plugin result exceeded 64 KB." };
  } finally {
    await client.close();
  }
}
