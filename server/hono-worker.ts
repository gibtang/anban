import { Hono } from "hono";

type NextService = {
  fetch(request: Request): Promise<Response>;
};

type Bindings = {
  NEXT_APP: NextService;
};

const CACHE_DURATION = 60 * 60 * 1000;
let cachedStars: { count: number; timestamp: number } | null = null;

const app = new Hono<{ Bindings: Bindings }>();

app.get("/api/github/stars", async (c) => {
  const now = Date.now();
  if (cachedStars && now - cachedStars.timestamp < CACHE_DURATION) {
    return c.json({ stars: cachedStars.count });
  }

  try {
    const response = await fetch("https://api.github.com/repos/gibtang/anban", {
      headers: {
        Accept: "application/vnd.github.v3+json",
        "User-Agent": "Anban-App",
      },
    });
    if (!response.ok) {
      return c.json({ stars: cachedStars?.count ?? 0 });
    }

    const data = (await response.json()) as { stargazers_count?: number };
    const stars = data.stargazers_count ?? 0;
    cachedStars = { count: stars, timestamp: now };
    return c.json({ stars });
  } catch {
    return c.json({ stars: cachedStars?.count ?? 0 });
  }
});

app.all("*", (c) => c.env.NEXT_APP.fetch(c.req.raw));

export default app;
