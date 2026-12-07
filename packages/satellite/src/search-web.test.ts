import assert from "node:assert/strict";
import { test } from "node:test";
import { createWebSearch } from "./search-web.ts";

test("Satellite web search uses the paired Hub endpoint and bearer token", async (t) => {
  const search = createWebSearch("https://hub.example/", "test-pairing-token");
  const results = [{
    title: "Node.js streams",
    url: "https://nodejs.org/api/stream.html",
    snippet: "Official API docs",
  }];
  const fetchMock = t.mock.method(globalThis, "fetch", async (input: URL, init: RequestInit) => {
    assert.equal(input.href, "https://hub.example/api/satellite/search/web");
    assert.equal(init.method, "POST");
    assert.equal(init.redirect, "error");
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer test-pairing-token");
    assert.deepEqual(JSON.parse(String(init.body)), { query: "Node.js streams" });
    return Response.json({ results });
  });
  assert.deepEqual(await search("Node.js streams"), results);
  fetchMock.mock.mockImplementationOnce(async () => Response.json({ error: "provider details" }, { status: 503 }));
  await assert.rejects(search("Node.js streams"), /Web search is unavailable on the Hub/);
  fetchMock.mock.mockImplementationOnce(async () => Response.json({ results: [{ ...results[0], url: "javascript:alert(1)" }] }));
  await assert.rejects(search("Node.js streams"), /invalid search results/);
});
