export function trimTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

export async function parseProblemDetail(response: Response): Promise<string> {
  const contentType = response.headers.get("content-type") ?? "";
  try {
    if (contentType.includes("json")) {
      const data = (await response.json()) as {
        detail?: string;
        title?: string;
        error?: string;
        message?: string;
      };
      return data.detail ?? data.error ?? data.message ?? data.title ?? `HTTP ${response.status}`;
    }
    const text = await response.text();
    return text.slice(0, 240) || `HTTP ${response.status}`;
  } catch {
    return `HTTP ${response.status}`;
  }
}

export function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}
