import { parse } from "yaml";

export interface Parsed {
  data: Record<string, unknown> | null;
  body: string;
  error?: string;
}

/** Split a Markdown file into its YAML front matter and body. */
export function parseFrontMatter(text: string): Parsed {
  const normalized = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) {
    return { data: null, body: normalized, error: "missing front matter (file must start with ---)" };
  }
  const end = normalized.indexOf("\n---", 4);
  if (end === -1) {
    return { data: null, body: normalized, error: "front matter is not closed with ---" };
  }
  const yamlText = normalized.slice(4, end);
  const rest = normalized.slice(end + 4).replace(/^[^\n]*\n?/, "");
  try {
    const data = parse(yamlText);
    if (data === null || typeof data !== "object" || Array.isArray(data)) {
      return { data: null, body: rest, error: "front matter must be a YAML mapping" };
    }
    return { data: data as Record<string, unknown>, body: rest };
  } catch (e) {
    return { data: null, body: rest, error: `invalid YAML: ${(e as Error).message.split("\n")[0]}` };
  }
}

/** Return the text under each "## Heading" of a Markdown body. */
export function sections(body: string): Map<string, string> {
  const out = new Map<string, string>();
  let current: string | null = null;
  let buf: string[] = [];
  let inFence = false;
  for (const line of body.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    const m = !inFence ? /^##\s+(.+?)\s*#*\s*$/.exec(line) : null;
    if (m) {
      if (current !== null) out.set(current, buf.join("\n").trim());
      current = m[1];
      buf = [];
    } else if (current !== null) {
      buf.push(line);
    }
  }
  if (current !== null) out.set(current, buf.join("\n").trim());
  return out;
}
