import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import {
  mkdtemp,
  mkdir,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { createServer, request as forwardHttp } from "node:http";
import { createServer as createProxy } from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { text } from "node:stream/consumers";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { promisify } from "node:util";
import { codingModelCatalog, machine, run } from "@mux/protocol";

async function until<T>(read: () => T | Promise<T>, reason: string) {
  for (let attempt = 0; attempt < 70; attempt += 1) {
    const result = await read();
    if (result) return result;
    await delay(250);
  }
  throw new Error(reason);
}

function listenPort(server: ReturnType<typeof createServer>) {
  const address = server.address();
  assert.ok(address && typeof address === "object");
  return address.port;
}

const dev = process.env.MUX_TEST_DEV === "1";

test(
  `Hub and Satellite CLI fixture (${dev ? "dev" : "built"}): owner, installer, Pi, offline queue and reconnect`,
  { timeout: 65_000 },
  async (t) => {
    const root = await mkdtemp(join(tmpdir(), "mux-int-"));
    const project = join(root, "project");
    const agent = join(root, "pi");
    const envFile = join(root, "test.env");
    await Promise.all([
      mkdir(project),
      mkdir(agent),
      writeFile(
        envFile,
        dev
          ? "OPENAI_API_KEY=fixture-key\nMUX_PI_PROVIDER=fixture\nMUX_PI_MODEL=local\nMUX_PI_REASONING=high\n"
          : "",
      ),
    ]);
    const calls: string[] = [];
    let started = 0;
    let waitingForSteer = false;
    let sawSteer = false;
    let taskToSubmit = "";
    const fixture = createServer((req, res) => {
      void (async () => {
        const input = JSON.parse(await text(req));
        const pi = req.url?.startsWith("/pi/");
        calls.push(req.url ?? "");
        if (!pi) {
          const payload = JSON.stringify(input.input ?? input.messages);
          const codingCompletion = payload.includes("A coding run completed.");
          if (!codingCompletion && payload.includes("Use the quick plan"))
            sawSteer = true;
          else if (
            !codingCompletion &&
            payload.includes("Plan while offline")
          ) {
            waitingForSteer = true;
            // Keep the first model request inside the steering window.
            await delay(2500);
            if (res.destroyed) return;
          }
          const wantsRun = Boolean(
            !codingCompletion &&
            taskToSubmit &&
            payload.includes("Start the fixture task"),
          );
          const toolCall =
            wantsRun && !payload.includes("function_call_output");
          const result = codingCompletion
            ? "The coding agent finished the fixture."
            : wantsRun
              ? "Fixture run submitted"
              : "Fixture planning reply";
          if (req.url?.endsWith("/responses")) {
            const item = toolCall
              ? {
                  type: "function_call",
                  id: "fc_fixture",
                  call_id: "call_fixture",
                  name: "submitCodingRun",
                  arguments: JSON.stringify({ taskId: taskToSubmit }),
                  status: "completed",
                }
              : {
                  type: "message",
                  id: "msg_fixture",
                  role: "assistant",
                  status: "completed",
                  content: [
                    { type: "output_text", text: result, annotations: [] },
                  ],
                };
            const response = {
              id: "resp_fixture",
              object: "response",
              created_at: 1,
              status: "completed",
              model: input.model,
              output: [item],
              usage: { input_tokens: 10, output_tokens: 5, total_tokens: 15 },
            };
            if (input.stream) {
              res.writeHead(200, { "Content-Type": "text/event-stream" });
              const event = (data: object) =>
                "data: " + JSON.stringify(data) + "\n\n";
              res.end(
                [
                  { type: "response.created", response },
                  {
                    type: "response.output_item.added",
                    output_index: 0,
                    item: toolCall
                      ? { ...item, status: "in_progress", arguments: "" }
                      : { ...item, status: "in_progress", content: [] },
                  },
                  ...(toolCall
                    ? [
                        {
                          type: "response.function_call_arguments.delta",
                          item_id: item.id,
                          output_index: 0,
                          delta: item.arguments,
                        },
                        {
                          type: "response.function_call_arguments.done",
                          item_id: item.id,
                          output_index: 0,
                          arguments: item.arguments,
                        },
                      ]
                    : [
                        {
                          type: "response.output_text.delta",
                          item_id: item.id,
                          output_index: 0,
                          content_index: 0,
                          delta: result,
                        },
                      ]),
                  { type: "response.output_item.done", output_index: 0, item },
                  { type: "response.completed", response },
                ]
                  .map(event)
                  .join(""),
              );
            } else
              res
                .writeHead(200, { "Content-Type": "application/json" })
                .end(JSON.stringify(response));
            return;
          }
          res.writeHead(200, { "Content-Type": "application/json" }).end(
            JSON.stringify({
              id: "chatcmpl_hub_fixture",
              object: "chat.completion",
              created: 1,
              model: input.model,
              choices: [
                {
                  index: 0,
                  message: { role: "assistant", content: result },
                  finish_reason: "stop",
                },
              ],
              usage: {
                prompt_tokens: 10,
                completion_tokens: 5,
                total_tokens: 15,
              },
            }),
          );
          return;
        }
        res.writeHead(200, { "Content-Type": "text/event-stream" });
        const chunk = (delta: object, reason: string | null = null) =>
          "data: " +
          JSON.stringify({
            id: "chatcmpl_fixture",
            object: "chat.completion.chunk",
            model: "local",
            created: 1,
            choices: [{ index: 0, delta, finish_reason: reason }],
          }) +
          "\n\n";
        const toolResults = (input.messages as { role: string }[]).filter(
          ({ role }) => role === "tool",
        ).length;
        if (toolResults < 2) {
          if (!toolResults) started += 1;
          const call = toolResults
            ? {
                name: "mux_publish_artifact",
                arguments: JSON.stringify({ path: "fixture.md" }),
              }
            : {
                name: "bash",
                arguments: JSON.stringify({
                  command:
                    started === 1
                      ? 'printf "%s\n" started >> attempts.txt; sleep 4; printf "%s\n" done > fixture.txt; printf "# Fixture report" > fixture.md'
                      : "sleep 15",
                }),
              };
          res.end(
            chunk({
              role: "assistant",
              tool_calls: [
                {
                  index: 0,
                  id: "call_" + toolResults,
                  type: "function",
                  function: call,
                },
              ],
            }) +
              chunk({}, "tool_calls") +
              "data: [DONE]\n\n",
          );
        } else {
          res.end(
            chunk({ role: "assistant", content: "Pi fixture finished." }) +
              chunk({}, "stop") +
              "data: [DONE]\n\n",
          );
        }
      })().catch(() => res.writeHead(500).end());
    }).listen(0, "127.0.0.1");
    await once(fixture, "listening");
    const fixtureOrigin = "http://127.0.0.1:" + listenPort(fixture);
    const portProbe = createServer().listen(0, "127.0.0.1");
    await once(portProbe, "listening");
    const port = listenPort(portProbe);
    const hubProbe = createServer().listen(0, "127.0.0.1");
    await once(hubProbe, "listening");
    const hubPort = listenPort(hubProbe);
    const hubOrigin = "http://127.0.0.1:" + hubPort;
    await new Promise<void>((resolve) => hubProbe.close(() => resolve()));
    await new Promise<void>((resolve) => portProbe.close(() => resolve()));
    let origin = "http://127.0.0.1:" + port;
    const cert = dev ? undefined : process.env.MUX_TEST_TLS_CERT;
    const key = dev ? undefined : process.env.MUX_TEST_TLS_KEY;
    if (cert && key) {
      const proxy = createProxy(
        { cert: await readFile(cert), key: await readFile(key) },
        (req, res) => {
          const target = forwardHttp(
            {
              host: "127.0.0.1",
              port,
              path: req.url,
              method: req.method,
              headers: {
                ...req.headers,
                host: "127.0.0.1:" + port,
                "x-forwarded-proto": "https",
                "x-forwarded-host": req.headers.host,
              },
            },
            (upstream) => {
              res.writeHead(upstream.statusCode ?? 502, upstream.headers);
              upstream.pipe(res);
            },
          );
          target.once("error", () => res.writeHead(502).end());
          req.pipe(target);
        },
      ).listen(0, "127.0.0.1");
      await once(proxy, "listening");
      const address = proxy.address();
      assert.ok(address && typeof address === "object");
      origin = "https://127.0.0.1:" + address.port;
      t.after(() => {
        proxy.close();
        proxy.closeAllConnections();
      });
    }
    await writeFile(
      join(agent, "models.json"),
      JSON.stringify({
        providers: {
          fixture: {
            baseUrl: fixtureOrigin + "/pi/v1",
            api: "openai-completions",
            apiKey: "fixture",
            models: [{ id: "local", reasoning: true }],
          },
        },
      }),
    );

    const cli = fileURLToPath(
      new URL(dev ? "./dev-cli.ts" : "./index.ts", import.meta.url),
    );
    const username = dev ? "dev" : "fixture_owner";
    const password = dev ? "dev" : "fixture-password";
    function environment(role: "hub" | "satellite") {
      return {
        PATH: process.env.PATH,
        NODE_EXTRA_CA_CERTS: process.env.NODE_EXTRA_CA_CERTS,
        HOME: root,
        MUX_STATE_DIR: join(root, role + "-state"),
        MUX_ENV_FILE: envFile,
        MUX_DEV_STATE_DIR: join(root, "dev-state"),
        PI_CODING_AGENT_DIR: agent,
        PI_OFFLINE: "1",
        OPENAI_API_KEY: dev ? undefined : "fixture-key",
        OPENAI_BASE_URL: fixtureOrigin + "/hub/v1",
        MUX_BOT_MODEL: "openai/gpt-4o-mini",
        DO_NOT_TRACK: "1",
      };
    }

    function mux(role: "hub" | "satellite", args: string[], input = "") {
      return new Promise<string>((resolve, reject) => {
        const child = execFile(
          process.execPath,
          [cli, ...args],
          { env: environment(role), timeout: 25_000 },
          (error, stdout, stderr) =>
            error
              ? reject(new Error(stderr || error.message))
              : resolve(stdout),
        );
        child.stdin?.end(input);
      });
    }

    const startHub = () => mux("hub", ["hub", "start"]);
    const stopHub = () => mux("hub", ["hub", "stop"]);

    t.after(async () => {
      await Promise.allSettled([
        mux("satellite", ["satellite", "stop"]),
        stopHub(),
      ]);
      fixture.close();
      fixture.closeAllConnections();
      await rm(root, { force: true, recursive: true });
    });

    assert.match(await mux("hub", []), /Hub: not installed/);
    if (dev) {
      const defaults = await mux("hub", ["install", "hub", "--no-start"]);
      assert.ok(
        defaults.includes(
          "Web: http://127.0.0.1:5173\nHub: http://127.0.0.1:5174",
        ),
      );
    }
    const networkArgs = [
      "--web-port",
      String(port),
      "--web-url",
      origin,
      "--hub-port",
      String(hubPort),
      "--hub-url",
      hubOrigin,
    ];
    const authInput = dev
      ? ""
      : "fixture_owner\nfixture-password\nfixture-password\n\n\n";
    const installed = await mux(
      "hub",
      ["install", "hub", "--no-start", ...networkArgs],
      authInput,
    );
    assert.ok(installed.includes(`Web: ${origin}\nHub: ${hubOrigin}`));
    assert.match(installed, /None connected \(Hub stopped\)/);
    const changedOrigin = "http://localhost:" + hubPort;
    const configured = await mux("hub", [
      "hub",
      "configure",
      "--hub-url",
      changedOrigin,
    ]);
    assert.ok(configured.includes("Hub: " + changedOrigin));
    await mux("hub", ["hub", "configure", "--hub-url", hubOrigin]);
    const initial = await startHub();
    assert.ok(initial.includes(origin));
    const supervisorPid = /PID (\d+)/.exec(initial)?.[1];
    assert.ok(supervisorPid);
    async function childPid(supervisor: string, entry: string) {
      const { stdout } = await promisify(execFile)("ps", [
        "-axo",
        "pid=,ppid=,command=",
      ]);
      const child = stdout
        .split("\n")
        .map((line) => line.trim().split(/\s+/))
        .find(
          ([, parent, ...command]) =>
            parent === supervisor &&
            command.some((part) => part.endsWith(entry)),
        );
      assert.ok(
        child,
        `The CLI did not launch ${entry} as a separate process.`,
      );
      return Number(child[0]);
    }

    const hubEntry = "/packages/hub/src/daemon.ts";
    await childPid(supervisorPid, hubEntry);
    const webPid = await childPid(
      supervisorPid,
      dev ? "/vite/bin/vite.js" : "/.output/server/index.mjs",
    );
    process.kill(webPid, "SIGTERM");
    const waitForHubStop = () =>
      until(
        async () =>
          (await mux("hub", ["hub", "status"])).includes("hub is stopped"),
        "The CLI still reports running after a child stopped.",
      );
    await waitForHubStop();
    const recovery = await startHub();
    const newSupervisorPid = /PID (\d+)/.exec(recovery)?.[1];
    assert.ok(newSupervisorPid);
    assert.notEqual(newSupervisorPid, supervisorPid);
    process.kill(await childPid(newSupervisorPid, hubEntry), "SIGTERM");
    await waitForHubStop();
    await startHub();
    assert.ok((await mux("hub", ["hub", "status"])).includes(origin));
    const overview = await mux("hub", []);
    assert.equal(
      overview.trim(),
      `Web: ${origin}\nHub: ${hubOrigin}\n\nSatellites:\nNone connected.`,
    );
    await assert.rejects(
      mux("hub", ["hub", "configure", "--hub-url", changedOrigin]),
      /hub stop before changing addresses/,
    );
    assert.equal((await fetch(origin + "/api/workspace")).status, 401);
    const publicRegistration = await fetch(origin + "/api/auth/sign-up/email", {
      method: "POST",
      headers: { origin, "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "outsider",
        password: "password-fixture",
        name: "Outsider",
        email: "outsider@mux.invalid",
      }),
    });
    assert.ok(publicRegistration.status >= 400);

    const guest = await fetch(origin, { redirect: "manual" });
    assert.equal(guest.status, 307);
    assert.equal(new URL(guest.headers.get("location")!, origin).pathname, "/signin");
    const signin = await fetch(origin + "/signin");
    assert.equal(signin.status, 200);
    const page = await signin.text();
    assert.match(page, /Sign in to Mux/);
    if (!dev) {
      const stylesheet = page.match(/\/assets\/[\w.-]+\.css/)?.[0];
      assert.ok(stylesheet);
      const css = await fetch(origin + stylesheet);
      assert.equal(css.status, 200);
      assert.match(css.headers.get("content-type") ?? "", /^text\/css/);
      await css.arrayBuffer();
    }
    assert.equal(
      (await fetch(origin + "/api/satellite/install/install.sh")).status,
      404,
    );
    assert.equal((await fetch(hubOrigin + "/internal/satellites")).status, 404);
    assert.equal((await fetch(hubOrigin + "/api/workspace")).status, 404);
    assert.equal(
      (await fetch(hubOrigin + "/api/satellite/install/install.sh")).status,
      401,
    );
    const setupAgain = await mux("hub", ["install", "hub"]);
    assert.ok(setupAgain.includes(origin));
    const signIn = await fetch(origin + "/api/auth/sign-in/username", {
      method: "POST",
      headers: { origin, "Content-Type": "application/json" },
      body: JSON.stringify({
        username,
        password,
      }),
    });
    assert.equal(signIn.status, 200, await signIn.text());
    if (!dev) {
      const anotherOrigin =
        "http://" + (process.env.MUX_TEST_LAN_HOST || "localhost") + ":" + port;
      const login = await fetch(anotherOrigin + "/api/auth/sign-in/username", {
        method: "POST",
        headers: { origin: anotherOrigin, "Content-Type": "application/json" },
        body: JSON.stringify({
          username: "fixture_owner",
          password: "fixture-password",
        }),
      });
      assert.equal(login.status, 200, await login.text());
      const lanCookie = login.headers.getSetCookie()[0];
      assert.doesNotMatch(lanCookie, /; Secure/i);
      assert.equal(
        (
          await fetch(anotherOrigin + "/api/workspace", {
            headers: { cookie: lanCookie.split(";")[0] },
          })
        ).status,
        200,
      );
    }
    const sessionCookie = signIn.headers.getSetCookie()[0];
    if (cert && key) assert.match(sessionCookie, /; Secure/i);
    const cookie = sessionCookie.split(";")[0];
    const auth = { cookie, origin, "Content-Type": "application/json" };
    const jwks = await fetch(origin + "/api/auth/jwks");
    assert.equal(jwks.status, 200);
    const { keys } = await jwks.json() as { keys: Record<string, unknown>[] };
    assert.ok(keys.length > 0);
    assert.ok(keys.every((key) => !("d" in key)));
    assert.equal(
      (await fetch(origin + "/api/auth/token", { headers: auth })).status,
      404,
    );
    const session = await fetch(origin + "/api/auth/get-session", { headers: auth });
    assert.equal(session.status, 200);
    assert.equal(session.headers.has("set-auth-jwt"), false);

    const pluginDraft = (await mux("hub", ["plugin", "init", "fixture-skill"])).trim();
    await mkdir(join(pluginDraft, "skills"));
    await writeFile(join(pluginDraft, "plugin.json"), JSON.stringify({
      specVersion: 1,
      id: "fixture-skill",
      name: "Fixture Skill",
      tools: {},
      skills: { review: "Review the fixture." },
    }));
    await writeFile(join(pluginDraft, "skills", "review.md"), "Review the fixture.");
    const readPluginSkill = async () => {
      const response = await fetch(origin + "/api/workspace/bot/skills", { headers: auth });
      assert.equal(response.status, 200);
      const { skills } = await response.json() as { skills: { id: string; enabled: boolean }[] };
      return skills.find(({ id }) => id === "plugin:fixture-skill/review");
    };
    assert.equal(await readPluginSkill(), undefined);
    await mux("hub", ["plugin", "enable", "fixture-skill"]);
    const pluginSkill = await readPluginSkill();
    assert.equal(pluginSkill?.id, "plugin:fixture-skill/review",
      "The running Hub must read plugins enabled by the CLI");
    assert.equal(pluginSkill.enabled, false);

    const workspacePage = await fetch(origin + "/", { headers: auth });
    assert.equal(workspacePage.status, 200);
    const workspaceHtml = await workspacePage.text();
    assert.doesNotMatch(workspaceHtml, /Sign in to Mux/);
    if (dev) assert.match(workspaceHtml, /Dev Workspace/);
    assert.ok(
      workspaceHtml.includes("plugin:fixture-skill/review"),
      "The signed-in page must include the prefetched bot skills for hydration",
    );
    const publicSignIn = await fetch(origin + "/signin");
    assert.doesNotMatch(await publicSignIn.text(), /plugin:fixture-skill\/review/);
    const workspace = () =>
      fetch(origin + "/api/workspace", { headers: auth })
        .then((result) => result.json())
        .then((data) => machine.parse(data));
    const submit = (suffix: string, body?: object) =>
      fetch(origin + "/api/workspace/" + suffix, {
        method: "POST",
        headers: auth,
        body: JSON.stringify(body ?? {}),
      });
    async function assertRestarted(role: "hub" | "satellite") {
      const before = await mux(role, [role, "status"]);
      const restarted = await mux(role, [role, "restart"]);
      const beforePid = /PID (\d+)/.exec(before)?.[1];
      const afterPid = /PID (\d+)/.exec(restarted)?.[1];
      assert.ok(beforePid && afterPid, restarted);
      assert.notEqual(afterPid, beforePid);
      assert.match(
        await mux(role, [role, "status"]),
        new RegExp(`PID ${afterPid}\\b`),
      );
    }
    // Restart before opening the event stream: a Hub restart closes it.
    await assertRestarted("hub");
    const eventCli = spawn(process.execPath, [cli, "hub", "events"], {
      env: environment("hub"),
      stdio: ["ignore", "pipe", "pipe"],
    });
    const eventExit = once(eventCli, "exit");
    t.after(() => {
      eventCli.kill();
    });
    let eventStatus = "";
    eventCli.stderr.setEncoding("utf8").on("data", (chunk: string) => {
      eventStatus += chunk;
    });
    const eventLines: string[] = [];
    createInterface({ input: eventCli.stdout }).on("line", (line) => {
      eventLines.push(line);
    });
    await until(
      () => eventStatus.includes("Listening for Hub events"),
      "The event CLI did not connect.",
    );
    const posted = await submit("chat", { message: "Plan while offline" });
    assert.equal(posted.status, 202);
    await until(
      () => waitingForSteer,
      "The initial bot run did not reach the model.",
    );
    const steered = await submit("chat", { message: "Use the quick plan" });
    assert.equal(steered.status, 202);
    const chat = await until(async () => {
      const state = (await workspace()).chat;
      if (state?.error)
        throw new Error(
          state.error + " Fixture endpoints: " + calls.join(", "),
        );
      return state?.messages.length === 3 ? state.messages : undefined;
    }, "The Hub did not save the fixture transcript.");
    assert.deepEqual(
      chat.map(({ content }) => content),
      ["Plan while offline", "Use the quick plan", "Fixture planning reply"],
    );

    assert.ok(sawSteer, "The model did not receive the steering message.");
    const botActivity = await fetch(origin + "/api/workspace/activity", {
      headers: auth,
    }).then((response) => response.json());
    assert.equal(
      botActivity.filter((entry: { kind: string }) => entry.kind === "bot")
        .length,
      1,
    );
    const invite = await mux("hub", ["satellite", "invite"]);
    const code = /\/invite#([\w-]{43})/.exec(invite)?.[1];
    assert.ok(code);
    assert.ok(invite.includes(hubOrigin));
    const invitePage = await (await fetch(origin + "/invite")).text();
    assert.match(invitePage, /Set up a Mux Satellite/);
    assert.ok(invitePage.includes(hubOrigin));
    const bearer = { authorization: "Bearer " + code };
    const installer = await fetch(
      hubOrigin + "/api/satellite/install/install.sh",
      { headers: bearer },
    );
    const script = await installer.text();
    assert.match(script, /Continue|confirmation|start the Satellite/);
    assert.match(script, /index\.ts" install satellite/);
    const archive = await fetch(
      hubOrigin + "/api/satellite/install/source.tar.gz",
      { headers: bearer },
    );
    assert.equal(archive.status, 200);
    const archiveFile = join(root, "satellite-source.tar.gz");
    await writeFile(archiveFile, new Uint8Array(await archive.arrayBuffer()));
    const contents = await new Promise<string>((resolve, reject) =>
      execFile("tar", ["-tzf", archiveFile], (error, stdout) =>
        error ? reject(error) : resolve(stdout),
      ),
    );
    for (const source of [
      "packages/ui/package.json",
      "plugins/api/package.json",
      "plugins/core/package.json",
      "packages/satellite/src/report-run.ts",
      "packages/cli/src/satellite-commands.ts",
      "packages/satellite/src/runs/state.ts",
      "packages/satellite/src/runs/artifacts.ts",
      "packages/satellite/src/projects/git.ts",
    ])
      assert.ok(contents.split("\n").includes(source), source);
    assert.doesNotMatch(contents, /\.test\.ts|\.env(?:$|\.)/m);
    assert.match(
      await mux(
        "satellite",
        [
          "install",
          "satellite",
          "--hub",
          hubOrigin,
          "--code",
          code,
          "--name",
          "Fixture Satellite",
          "--project",
          project,
          ...(dev ? [] : ["--model", "fixture/local"]),
        ],
        "y\n",
      ),
      /Satellite connected/,
    );
    assert.match(
      await mux("hub", []),
      /Satellites:\s+Fixture Satellite: Connected/,
    );
    await assertRestarted("satellite");
    await until(async () => {
      const overview = await mux("hub", []);
      return /Satellites:\s+Fixture Satellite: Connected/.test(overview);
    }, "The same Satellite did not reconnect after restart.");
    assert.equal(
      (await fetch(origin + "/api/workspace", { headers: auth })).status,
      200,
    );

    assert.equal(
      (
        await fetch(hubOrigin + "/api/satellite/install/install.sh", {
          headers: bearer,
        })
      ).status,
      401,
    );
    const selected = await until(
      async () => (await workspace()).projectId,
      "The Satellite project did not register.",
    );
    const target = (await workspace()).machines?.find(
      (machine) => machine.online,
    );
    assert.ok(target);
    const workerId = crypto.randomUUID();
    const custom = await submit("workers/custom", {
      id: workerId,
      machineId: target.id,
      name: "Fixture Worker",
      description: "A Satellite-local worker",
      instructions: "Collect the result.",
    });
    assert.equal(custom.status, 201, await custom.clone().text());
    assert.equal((await custom.json()).satelliteName, "Fixture Satellite");
    const satelliteState = join(
      root,
      dev ? "dev-state" : "satellite-state",
      "satellite",
    );
    assert.equal(
      await readFile(
        join(satelliteState, "workers", "custom", workerId, "AGENTS.md"),
        "utf8",
      ),
      "Collect the result.",
    );
    const catalog = await fetch(origin + "/api/workspace/workers/custom", {
      headers: auth,
    });
    assert.equal(catalog.status, 200);
    assert.deepEqual(
      (await catalog.json()).workers.map((worker: { id: string }) => worker.id),
      [workerId],
    );
    await assert.rejects(
      mux("satellite", ["satellite", "set-hub", origin]),
      /stop before changing/,
    );
    await mux("satellite", ["satellite", "stop"]);
    const pairingPath = join(satelliteState, "pairing.json");
    const originalPairing = JSON.parse(await readFile(pairingPath, "utf8"));
    await mux("satellite", ["satellite", "set-hub", origin]);
    assert.equal(
      JSON.parse(await readFile(pairingPath, "utf8")).origin,
      origin,
    );
    await assert.rejects(
      mux("satellite", ["install", "satellite", "--hub", hubOrigin]),
      /satellite set-hub/,
    );
    await mux("satellite", ["satellite", "set-hub", hubOrigin]);
    assert.deepEqual(
      JSON.parse(await readFile(pairingPath, "utf8")),
      originalPairing,
    );

    await until(
      async () => !(await workspace()).online,
      "The Hub still sees a stopped Satellite as online.",
    );
    const created = await submit("plugins/core/tools/task_create", {
      title: "Fixture coding job",
      description: "Run the fixture tool once.",
      projectId: selected,
    });
    assert.equal(created.status, 201, await created.clone().text());
    const { id: taskId } = await created.json();
    taskToSubmit = taskId;
    const built = await submit("chat", {
      message: "Start the fixture task " + taskId,
    });
    assert.equal(built.status, 202);
    const queued = await until(async () => {
      const snapshot = await workspace();
      if (snapshot.chat?.error) throw new Error(snapshot.chat.error);
      return snapshot.chat?.messages.at(-1)?.content === "Fixture run submitted"
        ? snapshot.runs.find((entry) => entry.taskId === taskId)
        : undefined;
    }, "The bot did not submit the task through its coding-run tool.");
    assert.equal(queued.status, "queued");
    assert.equal(queued.deliveryStatus, "pending");
    assert.equal(started, 0);
    await until(
      () =>
        eventLines.some((line) =>
          line.includes('"topic":"codingRuns.all.create"'),
        ),
      "The event CLI did not receive the coding run.",
    );
    const hubEvents = eventLines.map((line) => JSON.parse(line));
    const expected = [
      "chats.all.messageReceived",
      "satellite.connected",
      "satellite.disconnected",
      "tasks.all.create",
      "codingRuns.all.create",
    ];
    for (const topic of expected) {
      const event = hubEvents.find((record) => record.topic === topic);
      assert.ok(event, "Missing event: " + topic);
      assert.ok(Number.isFinite(Date.parse(event.timestamp)));
    }
    assert.ok(
      hubEvents.some(
        (event) =>
          event.topic === "chats.all.messageReceived" &&
          event.scopedTopic === `chats.${event.payload.chatId}.messageReceived`,
      ),
    );
    assert.doesNotMatch(
      eventLines.join("\n"),
      /Plan while offline|fixture-key/,
    );
    await stopHub();
    assert.deepEqual(await eventExit, [0, null]);
    await startHub();
    const readRun = () =>
      fetch(origin + "/api/workspace/runs/" + queued.id, { headers: auth })
        .then((response) => response.json())
        .then((data) => run.parse(data));
    assert.equal((await readRun()).status, "queued");
    await mux("satellite", ["satellite", "start"]);
    try {
      await until(
        async () => started === 1,
        "The Satellite did not dispatch the queued run.",
      );
    } catch (error) {
      for (const role of ["hub", "satellite"] as const) {
        console.error(role, await mux(role, [role, "status"]));
        const directory = join(root, dev ? "dev-state" : role + "-state", role);
        console.error(
          await readFile(join(directory, "service.log"), "utf8").catch(
            () => "",
          ),
        );
      }
      console.error("run", await readRun(), "calls", calls);
      throw error;
    }
    await stopHub();
    await startHub();
    const finished = await until(async () => {
      const result = await readRun();
      return ["completed", "stopped", "failed", "interrupted"].includes(
        result.status,
      )
        ? result
        : undefined;
    }, "The Hub did not receive the Pi result.");
    assert.equal(finished.status, "completed", JSON.stringify(finished));
    assert.match(finished.result, /Pi fixture finished/);
    assert.ok(
      finished.events.includes(
        "Coding agent started on the selected Satellite",
      ),
    );
    assert.equal(started, 1);
    assert.equal(
      (await readFile(join(project, "attempts.txt"), "utf8")).trim(),
      "started",
    );
    assert.equal(
      (await readFile(join(project, "fixture.txt"), "utf8")).trim(),
      "done",
    );
    const state = await until(async () => {
      const snapshot = await workspace();
      return snapshot.chat?.messages.at(-1)?.content ===
        "The coding agent finished the fixture."
        ? snapshot
        : undefined;
    }, "The bot did not respond to the coding completion.");
    assert.equal(state.chat?.tasks[0].status, "in_progress");
    const files = await until(async () => {
      const items = await fetch(origin + "/api/workspace/artifacts", {
        headers: auth,
      }).then((response) => response.json());
      return items.length ? items : undefined;
    }, "The Hub did not import the Satellite artifact.");
    assert.equal(files.length, 1);
    assert.equal(
      await (
        await fetch(origin + "/api/workspace/artifacts/" + files[0].id, {
          headers: auth,
        })
      ).text(),
      "# Fixture report",
    );
    const sessions = join(
      root,
      dev ? "dev-state" : "satellite-state",
      "satellite",
      "sessions",
    );
    const native = (await readdir(sessions, { recursive: true })).find(
      (file) => file.includes(queued.id) && file.endsWith(".jsonl"),
    );
    assert.ok(native);
    const modelResponse = await fetch(
      origin + "/api/workspace/runs/" + queued.id + "/models",
      { headers: auth },
    );
    assert.equal(modelResponse.status, 200);
    const modelCatalog = codingModelCatalog.parse(await modelResponse.json());
    assert.equal(modelCatalog.defaultModel, "fixture/local");
    assert.ok(modelCatalog.models.some(({ id }) => id === "fixture/local"));
    const rawSessionUrl =
      origin + "/api/workspace/runs/" + queued.id + "/session?format=raw&offset=";
    assert.equal((await fetch(rawSessionUrl + "0")).status, 401);
    const rawSession = await until(async () => {
      const response = await fetch(rawSessionUrl + "0", { headers: auth });
      assert.equal(response.status, 200);
      return (await response.json()) as { text: string; next: number | null } | null;
    }, "The Hub did not proxy the full Satellite session.");
    let rawText = rawSession.text;
    let next = rawSession.next;
    while (next !== null) {
      const response = await fetch(rawSessionUrl + next, { headers: auth });
      assert.equal(response.status, 200);
      const page = (await response.json()) as { text: string; next: number | null };
      rawText += page.text;
      next = page.next;
    }
    assert.equal(rawText, await readFile(join(sessions, native), "utf8"));
    if (dev) {
      const history = await readFile(join(sessions, native), "utf8");
      assert.match(
        history,
        /"type":"model_change"[^\n]*"provider":"fixture","modelId":"local"/,
      );
      assert.match(
        history,
        /"type":"thinking_level_change"[^\n]*"thinkingLevel":"high"/,
      );
    }

    const second = await submit("plugins/core/tools/task_create", {
      title: "Control fixture",
      description: "Stop the second task.",
      projectId: selected,
    });
    const { id: secondTask } = await second.json();
    await until(
      async () =>
        (await workspace()).chat?.tasks.find((task) => task.id === secondTask)
          ?.satelliteOnline,
      "The task did not see its assigned Satellite online.",
    );
    const played = await submit("plugins/core/tools/task_start", { taskId: secondTask });
    assert.equal(played.status, 201, await played.clone().text());
    const secondRun = run.parse(await played.json());
    assert.equal(
      (await workspace()).chat?.tasks.find((task) => task.id === secondTask)
        ?.status,
      "in_progress",
    );
    await until(() => started === 2, "The control fixture did not start.");
    const steer = await submit("runs/" + secondRun.id + "/control", {
      action: "steer",
      message: "Prefer a shorter task.",
    });
    assert.equal(steer.status, 204, await steer.text());
    assert.equal(
      (await submit("runs/" + secondRun.id + "/control", { action: "stop" }))
        .status,
      204,
    );
    await until(async () => {
      const response = await fetch(
        origin + "/api/workspace/runs/" + secondRun.id,
        { headers: auth },
      );
      return run.parse(await response.json()).status === "stopped";
    }, "The Satellite did not report Stop.");
    await mux("satellite", ["satellite", "stop"]);
    await until(async () => !(await workspace()).online, "The Satellite did not go offline.");
    const unavailable = await fetch(rawSessionUrl + "0", { headers: auth });
    assert.equal(unavailable.status, 503);
    assert.match(await unavailable.text(), /Satellite is offline/);
  },
);
