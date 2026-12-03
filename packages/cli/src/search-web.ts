import { webSearchResponse, type WebSearch } from "@mux/protocol";

export function createWebSearch(origin: string, token: string): WebSearch {
  const url = new URL("/api/satellite/search/web", origin);
  return async (query, signal) => {
    const timeout = AbortSignal.timeout(12_000);
    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: {
          authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ query }),
        redirect: "error",
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
    } catch {
      throw new Error("Web search could not reach the Hub.");
    }
    if (!response.ok)
      throw new Error(
        response.status === 400 || response.status === 413
          ? "The Hub rejected the web search query."
          : "Web search is unavailable on the Hub.",
      );
    const parsed = webSearchResponse.safeParse(await response.json().catch(() => null));
    if (!parsed.success) throw new Error("The Hub returned invalid search results.");
    return parsed.data.results;
  };
}
