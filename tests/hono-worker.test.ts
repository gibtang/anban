import { afterEach, describe, expect, it } from "bun:test";
import app from "../server/hono-worker";

describe("Anban Hono preview worker", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("serves cached GitHub star counts natively", async () => {
    let githubCalls = 0;
    globalThis.fetch = (async () => {
      githubCalls += 1;
      return Response.json({ stargazers_count: 37 });
    }) as typeof fetch;

    const next = { fetch: async () => new Response("Next sidecar") };
    const request = () =>
      app.fetch(new Request("https://preview.example/api/github/stars"), { NEXT_APP: next });

    const first = await request();
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ stars: 37 });

    const second = await request();
    expect(await second.json()).toEqual({ stars: 37 });
    expect(githubCalls).toBe(1);
  });

  it("delegates all other routes to the existing OpenNext Worker", async () => {
    let forwardedUrl = "";
    const next = {
      fetch: async (request: Request) => {
        forwardedUrl = request.url;
        return new Response("Next sidecar", { status: 202 });
      },
    };

    const response = await app.fetch(
      new Request("https://preview.example/dashboard?view=mine"),
      { NEXT_APP: next },
    );

    expect(response.status).toBe(202);
    expect(await response.text()).toBe("Next sidecar");
    expect(forwardedUrl).toBe("https://preview.example/dashboard?view=mine");
  });
});
