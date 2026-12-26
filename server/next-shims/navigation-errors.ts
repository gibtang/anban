/**
 * next/navigation error surface shared by the server and client shim
 * variants: notFound()/redirect() throw the digest-tagged errors Next uses,
 * and the Hono page renderer translates them into real 404/3xx responses.
 */
export const NEXT_NOT_FOUND_DIGEST = "NEXT_NOT_FOUND";

export class NextNotFoundError extends Error {
  readonly digest = NEXT_NOT_FOUND_DIGEST;
  name = "NextNotFoundError";

  constructor() {
    super("NEXT_NOT_FOUND");
  }
}

export function notFound(): never {
  throw new NextNotFoundError();
}

export const NEXT_REDIRECT_DIGEST_PREFIX = "NEXT_REDIRECT;";

export function redirect(url: string, type: "replace" | "push" = "replace"): never {
  const error = new Error("NEXT_REDIRECT") as Error & { digest?: string };
  error.digest = `${NEXT_REDIRECT_DIGEST_PREFIX}${type};${url};`;
  throw error;
}

type NextDigestedError = Error & { digest?: string };

export function isNextNotFoundError(error: unknown): boolean {
  return error instanceof NextNotFoundError
    || (error instanceof Error && (error as NextDigestedError).digest === NEXT_NOT_FOUND_DIGEST);
}

export function isNextRedirectError(error: unknown): error is Error & { digest: string } {
  const digest = error instanceof Error ? (error as NextDigestedError).digest : undefined;
  return typeof digest === "string" && digest.startsWith(NEXT_REDIRECT_DIGEST_PREFIX);
}

/** Redirect target from a digest-tagged error, or null. */
export function redirectTargetOf(error: unknown): string | null {
  if (!isNextRedirectError(error)) return null;
  const digest = (error as NextDigestedError).digest;
  if (!digest) return null;
  const parts = digest.split(";");
  return parts[1] ?? null;
}
