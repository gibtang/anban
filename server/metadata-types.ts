export type MetadataLike = {
  title?: string;
  description?: string;
  authors?: Array<{ name?: string; url?: string }>;
  keywords?: string | string[];
  robots?: string | boolean | { index?: boolean | string; follow?: boolean | string };
  alternates?: { canonical?: string };
  openGraph?: {
    title?: string;
    description?: string;
    url?: string;
    siteName?: string;
    type?: string;
    locale?: string;
    images?: Array<{ url: string; width?: number; height?: number; alt?: string }>;
  };
  twitter?: {
    card?: string;
    title?: string;
    description?: string;
    images?: string | Array<string | { url: string }>;
  };
  icons?: { apple?: string };
};
