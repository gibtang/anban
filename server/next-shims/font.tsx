import type { ComponentType } from "react";

/**
 * next/font/google replacement for the Hono worker and the island bundles.
 * The real next/font requires the Next build pipeline (font manifest +
 * self-hosted files), so the shim surfaces only what app/layout.tsx uses —
 * the CSS variable names — and the document shell loads the identical
 * families from Google Fonts and defines the same variables on :root.
 */
type FontOptions = { variable?: string; weight?: string | string[]; subsets?: string[]; style?: string | string[] };

export function Instrument_Sans(options: FontOptions) {
  return { variable: options.variable ?? "--font-instrument-sans", className: "", style: {} };
}

export function Instrument_Serif(options: FontOptions) {
  return { variable: options.variable ?? "--font-instrument-serif", className: "", style: {} };
}

export function Geist_Mono(options: FontOptions) {
  return { variable: options.variable ?? "--font-geist-mono", className: "", style: {} };
}

/** Generic fallback so any other font import surfaces a clear runtime no-op
 * instead of a missing-export crash. */
export const GoogleFontShim: (options: FontOptions) => { variable: string; className: string; style: object } =
  (options) => ({ variable: options.variable ?? "--font-unknown", className: "", style: {} });

export default GoogleFontShim as unknown as ComponentType;
