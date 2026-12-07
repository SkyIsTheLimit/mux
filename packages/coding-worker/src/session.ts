import { webSearchExtension } from "./search-web.ts";
import { transcriptPage } from "./transcript.ts";
import { readRawSessionPage } from "./raw-session.ts";
import { mkdir, open, readFile, realpath } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, isAbsolute, join, relative, resolve, sep } from "node:path";
import { Type } from "typebox";
import { codingArtifact, isNativeRunData } from "@mux/protocol";
import type { CodingArtifact, WebSearch } from "@mux/protocol";
import {
  createAgentSession,
  createBashToolDefinition,
  DefaultResourceLoader,
  getAgentDir,
  ModelRuntime,
  migrateSessionEntries,
  parseSessionEntries,
  resolveCliModel,
  SessionManager,
  SettingsManager,
} from "@earendil-works/pi-coding-agent";

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

function createModelRuntime(agentDir: string) {
  return ModelRuntime.create({
    authPath: join(agentDir, "auth.json"),
    modelsPath: join(agentDir, "models.json"),
  });
}

function modelId(model: { provider: string; id: string }) {
  return model.provider + "/" + model.id;
}

export async function listCodingModels(folder: string, id: string, model?: string) {
  const agentDir = getAgentDir();
  const modelRuntime = await createModelRuntime(agentDir);
  const available = await modelRuntime.getAvailable();
  let defaultModel = model
    ? resolveCliModel({ cliModel: model, modelRuntime }).model
    : undefined;
  if (!model) {
    const settingsManager = SettingsManager.create(folder, agentDir);
    const resourceLoader = new DefaultResourceLoader({
      cwd: folder, agentDir, settingsManager, noExtensions: true,
      noSkills: true, noPromptTemplates: true, noContextFiles: true,
    });
    const directory = sessionDirectory();
    const path = SessionManager.findById(folder, id, directory);
    const entries = path ? SessionManager.open(path, directory, folder).getBranch() : undefined;
    // Ask the SDK what it would use without opening a real run or loading tools.
    const { session } = await createAgentSession({
      cwd: folder, agentDir, settingsManager, resourceLoader, modelRuntime,
      sessionManager: SessionManager.inMemory(folder, undefined, entries),
      noTools: "all",
    });
    defaultModel = session.model;
    session.dispose();
  }
  return {
    defaultModel: defaultModel ? modelId(defaultModel) : null,
    models: available.map((item) => ({ id: modelId(item), name: item.name })),
  };
}

export async function openCodingSession(
  folder: string,
  runId: string,
  model?: string,
  artifactUrl?: string,
  publishArtifact?: (file: CodingArtifact) => string | undefined,
  resume = false,
  searchWeb?: WebSearch,
  selectedModel?: string,
) {
  const agentDir = getAgentDir();
  const settings = SettingsManager.create(folder, agentDir);
  const loader = new DefaultResourceLoader({
    cwd: folder,
    agentDir,
    settingsManager: settings,
    noExtensions: true,
    disabledBuiltinExtensions: ["mcp"],
    noSkills: true,
    noPromptTemplates: true,
    noContextFiles: true,
    extensionFactories: [
      ...(searchWeb ? [webSearchExtension(searchWeb)] : []),
      ...(publishArtifact
        ? [
            (pi: ExtensionAPI) =>
              pi.registerTool({
                name: "mux_publish_artifact",
                label: "Publish artifact",
                description:
                  "Publish a requested deliverable file from the current worktree. Do not publish native session logs or tracing databases.",
                parameters: Type.Object({
                  path: Type.String(),
                  filename: Type.Optional(Type.String()),
                }),
                async execute(_toolCallId, input) {
                  const root = await realpath(folder);
                  const path = await realpath(resolve(root, input.path));
                  const local = relative(root, path);
                  if (
                    !local ||
                    local === ".." ||
                    local.startsWith(".." + sep) ||
                    isAbsolute(local)
                  )
                    throw new Error("Choose a file inside the current worktree.");
                  const file = await open(path, "r");
                  let body: Buffer;
                  try {
                    const info = await file.stat();
                    if (!info.isFile() || info.size > 256 * 1024)
                      throw new Error("Choose a regular file up to 256 KiB.");
                    const buffer = Buffer.alloc(256 * 1024 + 1);
                    const { bytesRead } = await file.read(buffer);
                    body = buffer.subarray(0, bytesRead);
                  } finally {
                    await file.close();
                  }
                  const parsed = codingArtifact.safeParse({
                    filename: input.filename ?? basename(path),
                    base64: body.toString("base64"),
                  });
                  if (!parsed.success || isNativeRunData(body))
                    throw new Error(
                      "Choose a valid deliverable file up to 256 KiB.",
                    );
                  const id = publishArtifact(parsed.data);
                  if (!id)
                    throw new Error(
                      "Only active runs can publish up to four artifacts.",
                    );
                  return {
                    content: [
                      { type: "text", text: "Published " + parsed.data.filename },
                    ],
                    details: { id },
                  };
                },
              }),
          ]
        : artifactUrl
          ? [
              (pi: ExtensionAPI) => {
                pi.registerTool(
                  createBashToolDefinition(folder, {
                    shellPath: settings.getShellPath(),
                    commandPrefix: settings.getShellCommandPrefix(),
                    spawnHook: (context) => ({
                      ...context,
                      env: { ...context.env, MUX_ARTIFACT_URL: artifactUrl },
                    }),
                  }),
                );
              },
            ]
          : []),
    ],
    appendSystemPrompt: artifactUrl
      ? [
          "When asked to publish a deliverable, POST JSON {filename, base64} with Content-Type application/json to $MUX_ARTIFACT_URL using bash. Publish only requested deliverables, at most four files of 256 KiB each. Never publish session logs or tracing databases.",
        ]
      : undefined,
  });
  await loader.reload();
  const modelRuntime = await createModelRuntime(agentDir);
  const chosen = selectedModel
    ? (await modelRuntime.getAvailable()).find((item) => modelId(item) === selectedModel)
    : undefined;
  if (selectedModel && !chosen)
    throw new Error("The selected model is no longer available on this Satellite.");
  const selection = !selectedModel && model
    ? resolveCliModel({ cliModel: model, modelRuntime })
    : undefined;
  if (selection?.error) throw new Error(selection.error);
  const directory = sessionDirectory();
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const existing = resume
    ? SessionManager.findById(folder, runId, directory)
    : undefined;
  if (resume && !existing)
    throw new Error("The completed native session is unavailable.");
  const sessionManager = existing
    ? SessionManager.open(existing, directory, folder)
    : SessionManager.create(folder, directory, { id: runId });
  return createAgentSession({
    cwd: folder,
    agentDir,
    settingsManager: settings,
    resourceLoader: loader,
    modelRuntime,
    model: chosen ?? selection?.model,
    thinkingLevel: selection?.thinkingLevel,
    sessionManager,
  });
}

function sessionDirectory() {
  return join(process.env.MUX_STATE_DIR || join(homedir(), ".mux"), "sessions");
}

async function readSessionText(folder: string, id: string) {
  const path = SessionManager.findById(folder, id, sessionDirectory());
  if (path) return readFile(path, "utf8");
}

export async function readRawPiSession(folder: string, id: string, offset: number) {
  const path = SessionManager.findById(folder, id, sessionDirectory());
  if (path) return readRawSessionPage(path, offset);
}

export async function readPiSession(folder: string, id: string, offset: number) {
  const source = await readSessionText(folder, id);
  if (source === undefined) return;
  const entries = parseSessionEntries(source);
  migrateSessionEntries(entries);
  return transcriptPage(
    entries.filter((entry) => entry.type !== "session"),
    offset,
  );
}
