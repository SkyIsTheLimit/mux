import { z } from "zod";
export { hubEventsChannel } from "./hub-events.ts";
export { isNativeRunData } from "./native-run-data.ts";
export { webSearchMaxQueryLength, webSearchQuery, webSearchResponse } from "./web-search.ts";
export type { WebSearch, WebSearchResult } from "./web-search.ts";

export const messageText = z.string().trim().min(1).max(8000);

export const maxPromptImages = 8;
export const maxPromptImageBytes = 4 * 1024 * 1024;
// Allow for base64 padding per image, JSON, and the escaped message text.
export const maxPromptRequestBytes =
  4 * Math.ceil(maxPromptImageBytes / 3) + 64 * 1024;
export const promptImageMimeType = z.enum([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
]);
const promptImage = z.object({
  mimeType: promptImageMimeType,
  base64: z
    .string()
    .min(4)
    .max(4 * Math.ceil(maxPromptImageBytes / 3))
    .base64(),
});
export type PromptImage = z.infer<typeof promptImage>;
const promptImages = z
  .array(promptImage)
  .max(maxPromptImages)
  .refine(
    (images) =>
      images.reduce((total, { base64 }) => {
        const padding = base64.endsWith("==")
          ? 2
          : base64.endsWith("=")
            ? 1
            : 0;
        return total + (base64.length * 3) / 4 - padding;
      }, 0) <= maxPromptImageBytes,
  );
const promptFields = {
  message: z.string().trim().max(8000),
  attachments: promptImages.optional(),
};
function hasPrompt(input: z.infer<z.ZodObject<typeof promptFields>>) {
  return Boolean(input.message || input.attachments?.length);
}
export const prompt = z.object(promptFields).refine(hasPrompt);
const codingModelId = z.string().max(512).regex(/^[^/\s]+\/[^\s]+$/);
export const codingModel = z.object({ id: codingModelId, name: z.string() });
export const codingModelCatalog = z.object({
  defaultModel: codingModelId.nullable(),
  models: codingModel.array(),
});
export type CodingModelCatalog = z.infer<typeof codingModelCatalog>;
const controlTarget = { continuationId: z.uuid().nullable().optional() };
export const control = z
  .discriminatedUnion("action", [
    z.object({ action: z.literal("stop"), ...controlTarget }),
    z.object({ action: z.literal("steer"), ...promptFields, ...controlTarget }),
    z.object({
      action: z.literal("followUp"),
      ...promptFields,
      ...controlTarget,
    }),
    z.object({
      action: z.literal("continue"),
      model: codingModelId.optional(),
      ...promptFields,
      ...controlTarget,
    }),
  ])
  .refine((input) => input.action === "stop" || hasPrompt(input));
export const runContinuation = z
  .object({
    id: z.uuid(),
    previousId: z.uuid().nullable(),
    requestedAt: z.number().int().nonnegative(),
    model: codingModelId.optional(),
    ...promptFields,
  })
  .refine(hasPrompt);
export type RunContinuation = z.infer<typeof runContinuation>;
export const runRequest = z.object({
  id: z.uuid(),
  prompt: messageText,
  localPath: z.string().min(1),
  taskId: z.uuid(),
  continuation: runContinuation.optional(),
});
export const runStatus = z.enum([
  "queued",
  "running",
  "completed",
  "stopped",
  "failed",
  "interrupted",
]);
export const run = z.object({
  id: z.uuid(),
  prompt: z.string(),
  taskId: z.uuid().optional(),
  status: runStatus,
  deliveryStatus: z.enum(["pending", "accepted"]).optional(),
  continuationId: z.uuid().optional(),
  model: codingModelId.optional(),
  result: z.string(),
  events: z.array(z.string()),
});
export const taskStatus = z.enum(["todo", "in_progress", "completed"]);
export const taskEdit = z
  .object({
    title: z.string().trim().min(1).max(120),
    description: z.string().trim().min(1).max(8000),
    projectId: z.uuid().nullable().optional(),
    worktreeId: z.uuid().nullable().optional(),
    status: taskStatus.optional(),
  })
  .refine(
    (input) => !input.worktreeId || Boolean(input.projectId),
    "Choose a project for the worktree.",
  );
export const newTask = taskEdit;
export type NewTask = z.infer<typeof newTask>;

export const artifactFilename = z
  .string()
  .trim()
  .min(1)
  .max(180)
  .refine((value) => value !== "." && value !== ".." && !/[\/\\]/.test(value))
  .refine((value) =>
    Array.from(value).every((char) => char.charCodeAt(0) >= 32),
  )
  .refine((value) => !/[\uD800-\uDFFF]/u.test(value));

const maxFileBytes = 256 * 1024;
const maxBase64Length = 4 * Math.ceil(maxFileBytes / 3);
export const codingArtifact = z.object({
  filename: artifactFilename,
  base64: z
    .string()
    .max(maxBase64Length)
    .base64()
    .refine((value) => {
      const padding = value.endsWith("==") ? 2 : value.endsWith("=") ? 1 : 0;
      return (value.length * 3) / 4 - padding <= maxFileBytes;
    }),
});
export type CodingArtifact = z.infer<typeof codingArtifact>;
export const maxRunArtifacts = 4;
export const artifact = z.object({
  id: z.uuid(),
  filename: z.string(),
  category: z.enum(["Markdown", "Images", "Others"]),
  preview: z.string(),
  botRunId: z.uuid().nullable(),
  codingRunId: z.uuid().nullable(),
  projectTaskId: z.string().nullable().optional(),
});
export type Artifact = z.infer<typeof artifact>;
export const session = z.object({
  id: z.uuid(),
  kind: z.enum(["bot", "coding"]),
  title: z.string(),
  titleFromUserMessage: z.boolean().optional(),
  startedAt: z.number(),
  updatedAt: z.number().optional(),
  status: z.enum([...runStatus.options, "superseded"]),
  attachments: z.array(artifact),
});
export type Session = z.infer<typeof session>;
const botRunSpan = z.object({
  id: z.string(),
  parentId: z.string().nullable(),
  type: z.string(),
  name: z.string(),
  startedAt: z.string(),
  endedAt: z.string().nullable(),
  model: z.string().nullable(),
  provider: z.string().nullable(),
  tool: z.string().nullable(),
  error: z.string().nullable(),
});
export type BotRunSpan = z.infer<typeof botRunSpan>;
export const botRunActivity = z.object({
  trigger: z.enum(["chat_message", "event", "schedule", "manual"]),
  input: z.string().nullable(),
  inputFromUser: z.boolean(),
  reply: z.string().nullable(),
  trace: z.array(botRunSpan).nullable().default([]),
});
export const task = z.object({
  hasRunHistory: z.boolean().optional(),
  satelliteOnline: z.boolean().optional(),
  runStatus: z.enum(["queued", "running"]).optional(),
  id: z.uuid(),
  content: z.string(),
  title: z.string().optional(),
  projectId: z.uuid().optional(),
  worktreeId: z.uuid().optional(),
  projectName: z.string().optional(),
  updatedAt: z.number().int().nonnegative().optional(),
  status: z.enum([
    "todo",
    "in_progress",
    "queued",
    "running",
    "completed",
    "stopped",
    "failed",
    "interrupted",
  ]),
});
export const messageMention = z.object({
  startOffset: z.number().int().min(0).max(7999),
  endOffset: z.number().int().min(1).max(8000),
  mentionedActorId: z.uuid(),
});
export type MessageMention = z.infer<typeof messageMention>;
export const messageMentions = z.array(messageMention).max(32);
export const chatMessage = z.object({
  id: z.uuid(),
  role: z.enum(["user", "assistant"]),
  content: z.string(),
  authorActorId: z.uuid().optional(),
  authorName: z.string().optional(),
  mentions: messageMentions.optional(),
  replyToMessageId: z.uuid().nullable().optional(),
  attachments: z.array(artifact).default([]),
});
export const orchestratorChat = z.object({
  id: z.uuid().optional(),
  messages: z.array(chatMessage),
  tasks: z.array(task),
  pending: z.boolean(),
  typingBotIds: z.array(z.uuid()).optional(),
  responders: z
    .object({
      bots: z.array(
        z.object({
          id: z.uuid(),
          name: z.string(),
          isDefault: z.boolean(),
        }),
      ),
      defaultBotActorId: z.uuid().optional(),
    })
    .optional(),
  needsResponderMessageId: z.uuid().optional(),
  error: z.string(),
});
export const localFolderPath = z.string().min(1).max(4096);
export const folderListing = z.object({
  path: localFolderPath,
  parent: localFolderPath.nullable(),
  folders: z.array(z.object({ name: z.string(), path: localFolderPath })),
});
export type FolderListing = z.infer<typeof folderListing>;

export const projectId = z.uuid();
export const projectLink = z.object({
  projectId,
  worktreeId: z.uuid(),
});
export type ProjectLink = z.infer<typeof projectLink>;
export const projectOption = z.object({
  id: projectId,
  name: z.string(),
  machine: z.string(),
  path: localFolderPath,
  worktrees: z
    .array(
      z.object({
        id: z.uuid(),
        localPath: localFolderPath,
        machine: z.string().optional(),
        online: z.boolean().optional(),
      }),
    )
    .optional(),
});

export const workspaceBot = z.object({
  id: z.uuid(),
  name: z.string(),
  presetKey: z.string().nullable(),
});
export type WorkspaceBot = z.infer<typeof workspaceBot>;

export const workspaceChatSummary = z.object({
  id: z.uuid(),
  title: z.string().nullable(),
  botId: z.uuid().nullable().optional(),
});
export type WorkspaceChatSummary = z.infer<typeof workspaceChatSummary>;
export const workspaceChatSelection = z.object({
  chat: z.uuid().optional().catch(undefined),
});

export const machine = z.object({
  name: z.string(),
  project: z.string(),
  runs: z.array(run),
  online: z.boolean().optional(),
  machines: z
    .array(z.object({ id: z.uuid(), name: z.string(), online: z.boolean() }))
    .optional(),
  busy: z.boolean().optional(),
  projectId: z.uuid().optional(),
  projects: z.array(projectOption).optional(),
  bots: z.array(workspaceBot).optional(),
  chats: z.array(workspaceChatSummary).optional(),
  workspaceChatId: z.uuid().optional(),
  chat: orchestratorChat.optional(),
});
export const gitCheckout = z.object({
  commonDir: localFolderPath,
  mainPath: localFolderPath,
  remotes: z.array(
    z.object({ name: z.string().min(1), locator: z.string().min(1) }),
  ),
  containingPath: localFolderPath.optional(),
  worktrees: z
    .array(z.object({ rootPath: localFolderPath, isMain: z.boolean() }))
    .optional(),
  namedRemotes: z
    .array(
      z.object({
        name: z.string().min(1),
        urls: z.array(
          z.object({
            kind: z.enum(["url", "pushurl"]),
            ordinal: z.int().nonnegative(),
            url: z.string(),
            repository: z
              .object({
                provider: z.string().min(1),
                providerHost: z.string().min(1),
                providerRepositoryId: z.string().min(1),
              })
              .optional(),
          }),
        ),
      }),
    )
    .optional(),
});
export type GitCheckout = z.infer<typeof gitCheckout>;

export const gatewaySnapshot = machine
  .omit({ chat: true, online: true })
  .extend({
    runs: z.array(
      run.extend({
        artifactIds: z.array(z.uuid()).max(maxRunArtifacts).optional(),
      }),
    ),
    rootPath: z.string().min(1),
    autoProject: z.boolean().optional(),
    worktreePaths: z.array(z.string().min(1)).min(1),
    checkout: gitCheckout.nullable().optional(),
  });
export type GatewaySnapshot = z.infer<typeof gatewaySnapshot>;
export type RunRequest = z.infer<typeof runRequest>;
export type Control = z.infer<typeof control>;
export type Run = z.infer<typeof run>;
export type Task = z.infer<typeof task>;
export type TaskEdit = z.infer<typeof taskEdit>;
export type ChatMessage = z.infer<typeof chatMessage>;
export type OrchestratorChat = z.infer<typeof orchestratorChat>;
export type Machine = z.infer<typeof machine>;

export const gatewayInstanceId = z.uuidv4();

export function pairedGatewayRoot(uid: number) {
  return `/tmp/mux-pair-${uid}`;
}

export function pairedGatewayDirectory(
  uid: number,
  port: number,
  instanceId: string,
) {
  return `${pairedGatewayRoot(uid)}/${port}-${gatewayInstanceId.parse(instanceId)}`;
}

export const satelliteRequest = z.object({
  id: z.uuid(),
  path: z.string().max(8192),
  body: z.record(z.string(), z.unknown()).optional(),
});

export const satelliteReply = z.object({
  id: z.uuid(),
  status: z.number().int().min(200).max(599),
  data: z.unknown(),
});

export const workspaceAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("switch"), id: z.uuid() }),
  z.object({
    action: z.literal("create"),
    name: z.string().trim().min(1).max(120),
    description: z.string().trim().max(2000),
  }),
]);

export function parseHubOrigin(value: string) {
  const url = new URL(value);
  if (
    (url.protocol !== "https:" && url.protocol !== "http:") ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error("Use an HTTP or HTTPS Hub address without a path.");
  }
  return url.origin;
}

export const gitCommand = z.discriminatedUnion("action", [
  z.object({ action: z.literal("status") }),
  z.object({ action: z.literal("diff") }),
  z.object({ action: z.literal("log") }),
  z.object({ action: z.literal("worktrees") }),
  z.object({
    action: z.literal("addWorktree"),
    path: localFolderPath,
    branch: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._/-]{0,199}$/),
  }),
  z.object({ action: z.literal("removeWorktree"), path: localFolderPath }),
  z.object({ action: z.literal("commit"), message: messageText }),
  z.object({ action: z.literal("fetch") }),
  z.object({ action: z.literal("pull") }),
  z.object({ action: z.literal("push") }),
]);
export type GitCommand = z.infer<typeof gitCommand>;

export const customWorker = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(240),
});
export const newCustomWorker = customWorker.extend({
  instructions: z.string().max(16_000),
});
export const customWorkerTarget = newCustomWorker.extend({
  machineId: z.uuid(),
});
export const customWorkerEntry = customWorker.extend({
  satelliteName: z.string(),
});
export const customWorkerCatalog = z.object({
  workers: z.array(customWorkerEntry),
  unavailable: z.array(z.string()),
});
export type NewCustomWorker = z.infer<typeof newCustomWorker>;
export type CustomWorkerTarget = z.infer<typeof customWorkerTarget>;

export * from "./run-transcript.ts";
