import { getSetting, setSetting } from "./db";
import { decrypt, encrypt } from "./secret";

// La voix : un serveur qui parle l'API audio d'OpenAI (Pokko Chirp, ou un autre). Rien n'est lourd ici :
// Open-Pokko ne fait que relayer le texte et le son.

type Config = { url: string; token?: string };

export const voiceConfig = (): Config | null => {
  const saved = getSetting("voice", null);
  return saved ? { url: saved.url, token: saved.token ? decrypt(saved.token) : undefined } : null;
};

const headers = (config: Config) => (config.token ? { Authorization: `Bearer ${config.token}` } : {});
const clean = (url: string) => String(url ?? "").trim().replace(/\/+$/, "");

// Ce qu'on lit à voix haute : le texte, sans la mise en forme ni le code.
export function spoken(markdown: string) {
  return String(markdown ?? "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/^\s{0,3}(#{1,6}|[-*+>]|\d+[.)])\s+/gm, "")
    .replace(/[*_~|#]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Vérifie le serveur avant de l'enregistrer.
export async function saveVoice(input: { url?: string; token?: string }) {
  const url = clean(input.url ?? "");
  if (!/^https?:\/\//.test(url)) throw new Error("L'adresse doit commencer par http:// ou https://.");
  const old = voiceConfig();
  const token = input.token === undefined ? old?.token : input.token.trim() || undefined;
  const response = await fetch(`${url}/voices`, { headers: headers({ url, token }), signal: AbortSignal.timeout(8000) }).catch(() => {
    throw new Error("Ce serveur de voix ne répond pas. Vérifie l'adresse et qu'il tourne.");
  });
  if (response.status === 401 || response.status === 403) throw new Error("Le serveur de voix refuse le jeton.");
  setSetting("voice", { url, ...(token ? { token: encrypt(token) } : {}) });
}

export const removeVoice = () => setSetting("voice", null);

// Reconnaissance vocale dans le cloud (Groq, OpenAI…) : seulement pour ce qu'on dicte. Ce qui tourne en continu
// (le mot de réveil des mains libres) reste sur le serveur de voix local : le micro n'est jamais envoyé en continu.
type Stt = Config & { model: string };
export const sttConfig = (): Stt | null => {
  const saved = getSetting("stt", null);
  return saved ? { url: saved.url, model: saved.model, token: saved.token ? decrypt(saved.token) : undefined } : null;
};

export async function saveStt(input: { url?: string; token?: string; model?: string }) {
  const url = clean(input.url ?? "");
  const model = String(input.model ?? "").trim().slice(0, 100);
  if (!/^https?:\/\//.test(url)) throw new Error("L'adresse doit commencer par http:// ou https://.");
  if (!model) throw new Error("Choisis le modèle de transcription (ex. whisper-large-v3-turbo).");
  const old = sttConfig();
  const token = input.token === undefined ? old?.token : input.token.trim() || undefined;
  const response = await fetch(`${url}/models`, { headers: headers({ url, token }), signal: AbortSignal.timeout(8000) }).catch(() => {
    throw new Error("Ce fournisseur ne répond pas. Vérifie l'adresse.");
  });
  if (response.status === 401 || response.status === 403) throw new Error("Le fournisseur refuse la clé.");
  // Quand il donne la liste de ses modèles, celui-ci doit y être.
  const json: any = response.ok ? await response.json().catch(() => null) : null;
  const ids = (Array.isArray(json?.data) ? json.data : []).map((m: any) => m?.id);
  if (ids.length && !ids.includes(model)) throw new Error(`Le modèle « ${model} » n'existe pas chez ce fournisseur.`);
  setSetting("stt", { url, model, ...(token ? { token: encrypt(token) } : {}) });
}

export const removeStt = () => setSetting("stt", null);

export async function voices(): Promise<{ voices: { id: string; label: string; lang?: string }[]; default: string } | null> {
  const config = voiceConfig();
  if (!config) return null;
  try {
    const response = await fetch(`${config.url}/voices`, { headers: headers(config), signal: AbortSignal.timeout(5000) });
    const json: any = response.ok ? await response.json() : null;
    if (json?.voices?.length) return { voices: json.voices.map((v: any) => ({ id: String(v.id), label: String(v.label ?? v.id), ...(v.lang ? { lang: String(v.lang) } : {}) })), default: String(json.default ?? json.voices[0].id) };
  } catch {
    // Un serveur sans liste de voix : on laisse le choix par défaut.
  }
  return { voices: [], default: "" };
}

export async function speak(text: string, voice: string, speed = 1) {
  const config = voiceConfig();
  if (!config) throw new Error("Aucun serveur de voix n'est configuré (Réglages → Voix).");
  const response = await fetch(`${config.url}/audio/speech`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers(config) },
    body: JSON.stringify({ model: "tts-1", input: text, voice, speed, response_format: "wav" }),
    signal: AbortSignal.timeout(120_000),
  }).catch(() => {
    throw new Error("Le serveur de voix ne répond pas.");
  });
  if (!response.ok) throw new Error(`Le serveur de voix a échoué (${response.status}).`);
  return { audio: await response.arrayBuffer(), type: response.headers.get("content-type") ?? "audio/wav" };
}

const EXTENSION = [["webm", "webm"], ["ogg", "ogg"], ["mp4", "mp4"], ["mpeg", "mp3"], ["wav", "wav"]];

// « hint » aide le modèle à écrire juste les noms propres (les Poks de l'utilisateur).
// La langue n'est pas imposée : on parle souvent une autre langue que celle de l'interface, et le modèle
// « traduirait » au lieu de transcrire.
export async function listen(audio: ArrayBuffer, mime: string, { hint = "", quick = false } = {}) {
  // Ce qu'on dicte part au service de reconnaissance s'il y en a un ; le mot de réveil, jamais.
  const cloud = quick ? null : sttConfig();
  const config: Config | null = cloud ?? voiceConfig();
  if (!config) throw new Error("Aucun serveur de voix n'est configuré (Réglages → Voix).");
  const extension = EXTENSION.find(([key]) => mime.includes(key))?.[1] ?? "webm";
  const form = new FormData();
  form.append("file", new Blob([audio], { type: mime || "audio/webm" }), `voix.${extension}`);
  form.append("model", cloud?.model ?? "whisper-1");
  if (hint) form.append("prompt", hint);
  // Pokko Chirp : réponse rapide et approximative, pour repérer une phrase de réveil. Les autres serveurs l'ignorent.
  if (quick) form.append("quick", "1");
  const response = await fetch(`${config.url}/audio/transcriptions`, { method: "POST", headers: headers(config), body: form, signal: AbortSignal.timeout(120_000) }).catch(() => {
    throw new Error("Le serveur de voix ne répond pas.");
  });
  if (!response.ok) throw new Error(`Le serveur de voix n'a pas compris (${response.status}).`);
  const json: any = await response.json().catch(() => ({}));
  return String(json.text ?? "").trim();
}
