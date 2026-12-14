/**
 * Runs a page's loads and returns their data or the error message. Pages show
 * the message themselves: production builds redact Server Component errors.
 */
export async function tryLoad<T>(load: () => Promise<T>): Promise<{ data: T; error: null } | { data: null; error: string }> {
  try {
    return { data: await load(), error: null };
  } catch (e) {
    return { data: null, error: e instanceof Error ? e.message : String(e) };
  }
}
