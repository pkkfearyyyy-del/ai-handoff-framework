/** Minimal Ollama chat client. No dependency, no key, loopback only unless the caller opts out. */
export interface ChatOptions {
  host?: string;
  model: string;
  system?: string;
  prompt: string;
  temperature?: number;
  seed?: number;
  /** Undefined leaves the model's default. */
  think?: boolean;
  contextTokens?: number;
  timeoutMs?: number;
  allowRemote?: boolean;
}

export interface ChatResult {
  text: string;
  seconds: number;
  /** "length" means the model ran out of room, often while thinking. */
  stop: string | null;
}

export const DEFAULT_HOST = "http://127.0.0.1:11434";

export function checkHost(host: string, allowRemote = false): URL {
  let url: URL;
  try {
    url = new URL(host);
  } catch {
    throw new Error(`invalid Ollama host "${host}"`);
  }
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Ollama host must use http or https");
  if (!local && !allowRemote) {
    throw new Error(`${url.hostname} is not this computer. The text would leave it. Add --allow-remote to accept that.`);
  }
  return url;
}

export async function chat(o: ChatOptions): Promise<ChatResult> {
  if (/[:-]cloud$/.test(o.model) && !o.allowRemote) {
    throw new Error(`${o.model} runs on a remote service. Add --allow-remote to accept that.`);
  }
  const url = new URL("/api/chat", checkHost(o.host ?? DEFAULT_HOST, o.allowRemote));
  const messages = [
    ...(o.system ? [{ role: "system", content: o.system }] : []),
    { role: "user", content: o.prompt },
  ];
  const started = performance.now();
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(o.timeoutMs ?? 600_000),
      body: JSON.stringify({
        model: o.model,
        messages,
        stream: false,
        ...(o.think === undefined ? {} : { think: o.think }),
        options: { temperature: o.temperature ?? 0, seed: o.seed ?? 1, num_ctx: o.contextTokens ?? 8192 },
      }),
    });
  } catch (e) {
    const err = e as Error;
    if (err.name === "TimeoutError") throw new Error(`${o.model} did not answer in time`);
    throw new Error(`cannot reach Ollama at ${url.origin}. Is it running?`);
  }
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    done_reason?: string;
    message?: { content?: string };
  };
  if (!res.ok || data.error) throw new Error(`Ollama: ${data.error ?? `HTTP ${res.status}`}`);
  return {
    text: data.message?.content ?? "",
    seconds: Math.round((performance.now() - started) / 100) / 10,
    stop: data.done_reason ?? null,
  };
}
