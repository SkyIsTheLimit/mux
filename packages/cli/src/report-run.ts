import type { Run } from "@mux/protocol";

export function createRunReporter(origin: string, token: string) {
  const pending = new Map<string, string>();
  let sending = false;

  async function flush() {
    if (sending || !pending.size) return;
    sending = true;
    try {
      await Promise.all(
        [...pending].map(async ([id, body]) => {
          const response = await fetch(
            new URL("/api/coding-runs/" + id, origin),
            {
              method: "PATCH",
              headers: {
                authorization: "Bearer " + token,
                "Content-Type": "application/json",
              },
              body,
              redirect: "error",
              signal: AbortSignal.timeout(5000),
            },
          ).catch(() => undefined);
          if (
            (response?.ok || response?.status === 404) &&
            pending.get(id) === body
          )
            pending.delete(id);
        }),
      );
    } finally {
      sending = false;
    }
  }

  const timer = setInterval(() => void flush(), 1000);
  timer.unref();
  return {
    report(run: Run) {
      pending.set(run.id, JSON.stringify(run));
      void flush();
    },
    async stop() {
      clearInterval(timer);
      await flush();
    },
  };
}
