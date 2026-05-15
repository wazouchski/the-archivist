/**
 * Tiny Ollama client used by the Archivist chat.
 *
 * Default endpoint is http://localhost:11434. If she wants to point at
 * a different host (e.g. NOMAD on another machine), she overrides via
 * settings — we read from localStorage and fall back to the default.
 */

const DEFAULT_BASE = 'http://localhost:11434';
const DEFAULT_CHAT_MODEL = 'qwen2.5:7b-instruct';
const DEFAULT_EMBED_MODEL = 'nomic-embed-text';

/** Read settings persisted by the chat UI's settings panel. */
export function getOllamaConfig() {
  return {
    baseUrl: localStorage.getItem('archivist.ollama.baseUrl') || DEFAULT_BASE,
    chatModel: localStorage.getItem('archivist.ollama.chatModel') || DEFAULT_CHAT_MODEL,
    embedModel: localStorage.getItem('archivist.ollama.embedModel') || DEFAULT_EMBED_MODEL,
  };
}

export function setOllamaConfig(partial) {
  if (partial.baseUrl !== undefined)
    localStorage.setItem('archivist.ollama.baseUrl', partial.baseUrl);
  if (partial.chatModel !== undefined)
    localStorage.setItem('archivist.ollama.chatModel', partial.chatModel);
  if (partial.embedModel !== undefined)
    localStorage.setItem('archivist.ollama.embedModel', partial.embedModel);
}

/**
 * Probe Ollama. Returns { ok, error?, models? }.
 */
export async function probeOllama() {
  const { baseUrl, chatModel, embedModel } = getOllamaConfig();
  try {
    const res = await fetch(`${baseUrl}/api/tags`, { method: 'GET' });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const json = await res.json();
    const models = (json.models || []).map(m => m.name);
    const haveChat = models.some(n => n.startsWith(chatModel.split(':')[0]));
    const haveEmbed = models.some(n => n.startsWith(embedModel.split(':')[0]));
    return { ok: true, models, haveChat, haveEmbed };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

/**
 * Embed a single string. Returns a Float32Array.
 */
export async function embedText(text) {
  const { baseUrl, embedModel } = getOllamaConfig();
  const res = await fetch(`${baseUrl}/api/embed`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: embedModel, input: text }),
  });
  if (!res.ok) {
    throw new Error(`Ollama /api/embed returned ${res.status}: ${await res.text().catch(() => '')}`);
  }
  const json = await res.json();
  const arr = Array.isArray(json.embeddings) ? json.embeddings[0]
            : Array.isArray(json.embedding)  ? json.embedding
            : null;
  if (!arr) throw new Error('Unexpected Ollama response shape');
  return new Float32Array(arr);
}

/**
 * Stream a chat completion. Calls onToken(chunkText) for each token,
 * then resolves with the full assembled string.
 *
 * @param {Object} opts
 * @param {Array<{role:string, content:string}>} opts.messages
 * @param {(t:string)=>void} opts.onToken
 * @param {AbortSignal}      [opts.signal]
 */
export async function chatStream({ messages, onToken, signal }) {
  const { baseUrl, chatModel } = getOllamaConfig();
  const res = await fetch(`${baseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: chatModel,
      messages,
      stream: true,
      options: {
        // Tuned for a learned-librarian voice: warm enough to be
        // conversational, controlled enough that paraphrase doesn't
        // drift into invention. Quote discipline is enforced by the
        // system prompt, not by clamping temperature to zero.
        temperature: 0.55,
        top_p: 0.9
      }
    }),
    signal,
  });
  if (!res.ok || !res.body) {
    throw new Error(`Ollama /api/chat returned ${res.status}`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  let full = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (!line) continue;
      let json;
      try { json = JSON.parse(line); } catch { continue; }
      const token = json.message?.content || '';
      if (token) {
        full += token;
        onToken?.(token);
      }
      if (json.done) return full;
    }
  }
  return full;
}
