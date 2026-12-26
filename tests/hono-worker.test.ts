import { afterEach, describe, expect, it } from "bun:test";
import app from "../server/hono-worker";

describe("Anban Hono production worker", () => {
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

    const request = () =>
      app.fetch(new Request("https://getanban.com/api/github/stars"), {});

    const first = await request();
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ stars: 37 });

    const second = await request();
    expect(await second.json()).toEqual({ stars: 37 });
    expect(githubCalls).toBe(1);
  });

  it("redirects unknown non-public routes to login without any OpenNext proxy", async () => {
    // Baseline contract (verified against the OpenNext worker before
    // cutover): middleware treats any non-public path as protected and
    // 307s to /login with the original path preserved in ?next=.
    let proxyCalls = 0;
    const next = {
      fetch: async () => {
        proxyCalls += 1;
        return new Response("Next sidecar", { status: 202 });
      },
    };

    const response = await app.fetch(
      new Request("https://www.getanban.com/definitely-not-a-route?view=mine"),
      // The migrated worker accepts the same env shape but must never
      // delegate to an OpenNext worker.
      { NEXT_APP: next } as Record<string, unknown>,
    );

    expect(proxyCalls).toBe(0);
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "/login?next=%2Fdefinitely-not-a-route%3Fview%3Dmine",
    );
    expect(await response.text()).not.toBe("Next sidecar");
  });
});
