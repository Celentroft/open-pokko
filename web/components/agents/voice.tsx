"use client";

import { useEffect, useRef, useState } from "react";
import { LoaderCircle, Mic, Square, Volume2, VolumeX } from "lucide-react";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// La voix dans le chat : un micro pour parler, un haut-parleur pour écouter. Le son passe par le
// serveur de voix (Pokko Chirp) ; sans lui, la lecture se fait avec la voix du navigateur.

export type VoiceStatus = { enabled: boolean; voices: { id: string; label: string }[]; default: string };
const NONE: VoiceStatus = { enabled: false, voices: [], default: "" };

let cached: Promise<VoiceStatus> | null = null;
export const refreshVoice = () => (cached = fetch("/api/voice").then((r) => (r.ok ? r.json() : NONE), () => NONE));

export function useVoiceStatus() {
  const [status, setStatus] = useState<VoiceStatus>(NONE);
  useEffect(() => {
    (cached ?? refreshVoice()).then(setStatus);
  }, []);
  return status;
}

// Coupe en phrases courtes : la première part vite, les suivantes se préparent pendant qu'on l'écoute.
export function pieces(text: string, size = 280) {
  const sentences = text.replace(/\s+/g, " ").trim().split(/(?<=[.!?…])\s+/);
  const out: string[] = [];
  let current = "";
  for (let sentence of sentences) {
    while (sentence.length > size) {
      const cut = sentence.lastIndexOf(" ", size) || size;
      out.push(sentence.slice(0, cut));
      sentence = sentence.slice(cut).trim();
    }
    if (current && current.length + sentence.length + 1 > size) {
      out.push(current);
      current = "";
    }
    current = `${current} ${sentence}`.trim();
  }
  return current ? [...out, current] : out;
}

let playing: { stop: () => void } | null = null;
let recording = false;
// Vrai quand un Pok parle ou que le micro du chat enregistre : les mains libres se taisent alors.
export const voiceBusy = () => recording || playing !== null || (typeof speechSynthesis !== "undefined" && speechSynthesis.speaking);

export function stopSpeaking() {
  playing?.stop();
  playing = null;
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
}

// Lit le texte à voix haute. `server` : passer par le serveur de voix, sinon la voix du navigateur.
export async function speakAloud(text: string, { agentId, server }: { agentId: string; server: boolean }) {
  stopSpeaking();
  const parts = pieces(text).slice(0, 8);
  if (!parts.length) return;
  if (!server) {
    if (typeof speechSynthesis === "undefined") return;
    for (const part of parts) {
      const utterance = new SpeechSynthesisUtterance(part.replace(/[*_`#>]/g, ""));
      utterance.lang = "fr-FR";
      speechSynthesis.speak(utterance);
    }
    return;
  }
  let stopped = false;
  const audio = new Audio();
  playing = {
    stop() {
      stopped = true;
      audio.pause();
    },
  };
  const me = playing;
  const fetchPart = (part: string): Promise<string | null> =>
    fetch("/api/voice/speak", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: part, agentId }) })
      .then((r) => (r.ok ? r.blob() : null))
      .then((blob) => (blob ? URL.createObjectURL(blob) : null))
      .catch(() => null);
  let next = fetchPart(parts[0]);
  for (let i = 0; i < parts.length; i++) {
    const url = await next;
    if (stopped || playing !== me) return;
    next = i + 1 < parts.length ? fetchPart(parts[i + 1]) : Promise.resolve(null);
    if (!url) continue;
    audio.src = url;
    await new Promise<void>((done) => {
      audio.onended = () => done();
      audio.onerror = () => done();
      audio.play().catch(() => done());
    });
    URL.revokeObjectURL(url);
  }
  if (playing === me) playing = null;
}

// Un clic pour parler, un clic pour finir. Le micro s'arrête aussi tout seul quand tu te tais.
export function MicButton({ onText, disabled }: { onText: (text: string) => void; disabled?: boolean }) {
  const [state, setState] = useState<"idle" | "listening" | "thinking">("idle");
  const [error, setError] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const stopListening = useRef<() => void>(() => {});
  const secure = typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";

  useEffect(() => () => stopListening.current(), []);

  async function start() {
    setError("");
    stopSpeaking();
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      return setError(t("Le micro est refusé : autorise-le dans le navigateur."));
    }
    const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find((m) => MediaRecorder.isTypeSupported(m));
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);

    // Quand la voix se tait pendant 2,5 s (après avoir parlé), on s'arrête : on a le droit de réfléchir.
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    context.createMediaStreamSource(stream).connect(analyser);
    const level = new Uint8Array(analyser.fftSize);
    let heard = false;
    let quietSince = Date.now();
    const started = Date.now();
    const watch = setInterval(() => {
      analyser.getByteTimeDomainData(level);
      const loud = Math.max(...level.map((v) => Math.abs(v - 128))) > (heard ? 7 : 12);
      if (loud) {
        heard = true;
        quietSince = Date.now();
      }
      if ((heard && Date.now() - quietSince > 2500) || Date.now() - started > 60_000 || (!heard && Date.now() - started > 8000)) rec.state === "recording" && rec.stop();
    }, 100);

    recording = true;
    const cleanup = () => {
      recording = false;
      clearInterval(watch);
      stream.getTracks().forEach((t) => t.stop());
      context.close().catch(() => {});
    };
    stopListening.current = () => {
      cleanup();
      if (rec.state === "recording") rec.stop();
    };
    rec.onstop = async () => {
      cleanup();
      if (!heard) return setState("idle");
      setState("thinking");
      try {
        const blob = new Blob(chunks, { type: rec.mimeType });
        const response = await fetch("/api/voice/listen", { method: "POST", headers: { "Content-Type": blob.type }, body: blob });
        const json = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(json.error || t("Je n’ai pas compris."));
        if (json.text) onText(json.text);
        else setError(t("Je n’ai rien entendu."));
      } catch (e) {
        setError(e.message);
      }
      setState("idle");
    };
    recorder.current = rec;
    rec.start();
    setState("listening");
  }

  const label = state === "listening" ? t("Arrêter l’enregistrement") : state === "thinking" ? t("Je t’écoute…") : secure ? t("Parler") : t("Le micro demande une connexion sécurisée (https)");
  return (
    <>
      <button
        type="button"
        aria-label={label}
        title={error || label}
        disabled={disabled || !secure || state === "thinking"}
        onClick={() => (state === "listening" ? recorder.current?.stop() : start())}
        className={cn("relative grid size-[46px] shrink-0 place-items-center rounded-full text-ink-3 hover:bg-hover hover:text-ink disabled:opacity-40", state === "listening" && "bg-[#FF7A59]/20 text-[#FF7A59]", error && "text-destructive")}
      >
        {state === "thinking" ? <LoaderCircle size={20} className="animate-spin" /> : state === "listening" ? <Square size={16} fill="currentColor" strokeWidth={0} /> : <Mic size={20} />}
        {state === "listening" && <span aria-hidden className="absolute inset-1 animate-ping rounded-full border-2 border-[#FF7A59]/60" />}
      </button>
      {error && <span role="alert" className="sr-only">{error}</span>}
    </>
  );
}

// Lire les réponses à voix haute, pour ce Pok.
export function SpeakerToggle({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      aria-label={on ? t("Ne plus lire les réponses à voix haute") : t("Lire les réponses à voix haute")}
      aria-pressed={on}
      title={on ? t("Les réponses sont lues à voix haute") : t("Lire les réponses à voix haute")}
      onClick={() => {
        if (on) stopSpeaking();
        onChange(!on);
      }}
      className={cn("grid size-[46px] shrink-0 place-items-center rounded-full hover:bg-hover", on ? "text-[#FF7A59]" : "text-ink-3 hover:text-ink")}
    >
      {on ? <Volume2 size={20} /> : <VolumeX size={20} />}
    </button>
  );
}
