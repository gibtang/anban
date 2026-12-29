// WebSite + WebApplication JSON-LD graph injected into every page body by the
// root layout (SEO audit 2026-12-24). Extracted from layout.tsx so the Hono
// worker and the client hydration islands render the exact same script the
// Next layout emits — single source, no drift.
export function RootJsonLdScript() {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify([
          {
            "@context": "https://schema.org",
            "@type": "WebSite",
            name: "Anban",
            url: "https://www.getanban.com",
            description:
              "The first open source kanban board where humans and AI agents collaborate as first-class citizens.",
          },
          {
            "@context": "https://schema.org",
            "@type": "WebApplication",
            name: "Anban",
            url: "https://www.getanban.com",
            applicationCategory: "BusinessApplication",
            operatingSystem: "Web",
            offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
          },
        ]),
      }}
    />
  );
}
