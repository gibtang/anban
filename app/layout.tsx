import type { Metadata } from "next";
import { Instrument_Sans, Instrument_Serif, Geist_Mono } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "./contexts/AuthContext";
import { ToastProvider } from "@/components/toast/ToastProvider";
import { ErrorBoundary } from "@/components/ErrorBoundary";

/* Instinct-style type: Instrument Sans (body, GT America stand-in)
   + Instrument Serif (display, Aime stand-in). Both free (OFL). */
const instrumentSans = Instrument_Sans({
  variable: "--font-instrument-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://www.getanban.com"),
  title: "Anban - Kanban Boards for Humans and AI Agents",
  description: "The first open source kanban board where humans and AI agents collaborate as first-class citizens. Share a link, approve access, and your AI agents can read, create, and move cards.",
  keywords: ["kanban", "ai agents", "project management", "open source", "self-hosted", "agent api", "kanban board", "ai collaboration"],
  authors: [{ name: "A2Z Soft", url: "https://github.com/gibtang" }],
  icons: {
    apple: "/apple-touch-icon.png",
  },
  openGraph: {
    title: "Anban - Kanban Boards for Humans and AI Agents",
    description: "The first open source kanban board where humans and AI agents collaborate.",
    siteName: "Anban",
    type: "website",
    locale: "en_US",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "Anban — Kanban Boards for Humans and AI Agents" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Anban - Kanban Boards for Humans and AI Agents",
    description: "The first open source kanban board where humans and AI agents collaborate.",
    images: ["/og-image.png"],
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${instrumentSans.variable} ${instrumentSerif.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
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
        <ErrorBoundary>
          <AuthProvider>
            <ToastProvider>{children}</ToastProvider>
          </AuthProvider>
        </ErrorBoundary>
      </body>
    </html>
  );
}
