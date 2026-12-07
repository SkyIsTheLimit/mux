# Local Mastra Studio

From the Mux repo root:

```sh
pnpm --filter @mux/bot-runtime studio [bot-id]
```

Open [Mastra Studio](http://127.0.0.1:4111/) and select **Observability → Traces**. By default Studio selects the bot with the most recent run in the dev Hub. Use a bot ID to inspect a different bot. Studio supports the same `MUX_DEV_STATE_DIR` and `MUX_ENV_FILE` overrides as the dev CLI.

Studio reads a temporary SQLite snapshot, not the live Hub. Restart it to load more recent traces. Test chats use the selected bot’s model and instructions from startup, but do not run Hub tools or post to Mux. Testing a model requires valid credentials.
