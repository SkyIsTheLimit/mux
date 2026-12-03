import { z } from "zod";

export const webSearchMaxQueryLength = 500;
export const webSearchQuery = z.string().trim().min(1).max(webSearchMaxQueryLength);
export const webSearchResponse = z.object({
  results: z.array(z.object({
    title: z.string(),
    url: z.url({ protocol: /^https?$/ }),
    snippet: z.string(),
  })).max(5),
});

export type WebSearchResult = z.infer<typeof webSearchResponse>["results"][number];
export type WebSearch = (query: string, signal?: AbortSignal) => Promise<WebSearchResult[]>;
