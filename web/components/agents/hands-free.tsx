"use client";

import { useEffect, useRef, useState } from "react";
import { Ear, EarOff } from "lucide-react";
import { useVoiceStatus, voiceBusy } from "@/components/agents/voice";
import { useToast } from "@/components/ui/feedback";
import { matchWake } from "@/lib/wake";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// Mains libres : on dit « Hey Akali, … » et le Pok répond à voix haute.
// Éteint tant qu'on ne l'allume pas. Allumé, seuls les passages où quelqu'un parle sont envoyés à ton
// propre serveur de voix ; rien n'est gardé.

const KEY = "pokko-hands-free";
const ARMED_MS = 8000; // après « Hey Akali » tout seul, on a ce temps pour poser la question

let queued: { id: string; text: string } | null = null;

// Le chat du Pok vient chercher ce qu'on lui a dit.
export function takeSpoken(id: string) {
  if (queued?.id !== id) return null;
  const { text } = queued;
  queued = null;
  return text;
}

export function HandsFree({ agents, onOpen }: { agents: any[]; onOpen: (id: string) => void }) {
  const voice = useVoiceStatus();
  const toast = useToast();
  const [on, setOn] = useState(false);
  const [armed, setArmed] = useState("");
  const latest = useRef({ agents, onOpen });
  latest.current = { agents, onOpen };
  const wakeable = agents.filter((a) => a.wake && !a.paused);
  const possible = voice.enabled && wakeable.length > 0 && typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

  useEffect(() => setOn(localStorage.getItem(KEY) === "1"), []);
  const toggle = (next: boolean) => {
    localStorage.setItem(KEY, next ? "1" : "0");
    setOn(next);
  };

  useEffect(() => {
    if (!on || !possible) return;
    let over = false;
    let stream: MediaStream;
    let context: AudioContext;
    let timer: ReturnType<typeof setInterval>;
    let armedFor: { id: string; until: number } | null = null;

    const deliver = (id: string, text: string) => {
      armedFor = null;
      setArmed("");
      queued = { id, text };
      latest.current.onOpen(id);
      window.dispatchEvent(new Event("pokko-spoken"));
    };

    async function understand(blob: Blob) {
      const response = await fetch("/api/voice/listen", { method: "POST", headers: { "Content-Type": blob.type }, body: blob }).catch(() => null);
      const text: string = response?.ok ? ((await response.json()).text ?? "") : "";
      if (over || !text) return;
      const { agents } = latest.current;
      const woken = matchWake(text, agents.filter((a) => a.wake && !a.paused));
      if (woken?.rest) return deliver(woken.id, woken.rest);
      if (woken) {
        armedFor = { id: woken.id, until: Date.now() + ARMED_MS };
        setArmed(agents.find((a) => a.id === woken.id)?.name ?? "");
        return;
      }
      if (armedFor && Date.now() < armedFor.until) deliver(armedFor.id, text);
    }

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        context = new AudioContext();
        await context.resume();
      } catch {
        toast(t("Le micro est refusé : autorise-le dans le navigateur."), { tone: "error" });
        return toggle(false);
      }
      if (over) return stream.getTracks().forEach((track) => track.stop());
      const analyser = context.createAnalyser();
      context.createMediaStreamSource(stream).connect(analyser);
      const level = new Uint8Array(analyser.fftSize);
      const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find((m) => MediaRecorder.isTypeSupported(m));

      let recorder: MediaRecorder | null = null;
      let heard = 0;
      let quietSince = Date.now();
      let started = Date.now();
      let working = false;

      const stop = (keep: boolean) => {
        const current = recorder;
        recorder = null;
        if (!current || current.state !== "recording") return;
        if (!keep) current.ondataavailable = current.onstop = null;
        current.stop();
      };
      const start = () => {
        const chunks: Blob[] = [];
        const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
        rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
        rec.onstop = () => {
          working = true;
          understand(new Blob(chunks, { type: rec.mimeType })).finally(() => (working = false));
        };
        rec.start();
        recorder = rec;
        heard = 0;
        started = quietSince = Date.now();
      };

      // On enregistre en continu pour ne pas rogner le « Hey », et on jette tant que c'est silencieux.
      timer = setInterval(() => {
        if (armedFor && Date.now() >= armedFor.until && !heard) {
          armedFor = null;
          setArmed("");
        }
        // Pas d'écoute pendant qu'un Pok parle (il s'entendrait) ni pendant le micro du chat.
        if (voiceBusy() || working) return stop(false);
        if (!recorder) return start();
        analyser.getByteTimeDomainData(level);
        if (Math.max(...level.map((v) => Math.abs(v - 128))) > 12) {
          heard++;
          quietSince = Date.now();
        }
        const silence = Date.now() - quietSince;
        if (heard >= 3 && (silence > 1100 || Date.now() - started > 20_000)) stop(true);
        else if (silence > 3000 && Date.now() - started > 4000) stop(false); // rien que du silence (ou un clic)
      }, 100);
    })();

    return () => {
      over = true;
      clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
      context?.close().catch(() => {});
      setArmed("");
    };
  }, [on, possible]);

  if (!possible) return null;
  const phrases = wakeable.map((a) => `« ${a.wake} »`).join(", ");
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? t("Couper les mains libres") : t("Activer les mains libres")}
      title={on ? t("Mains libres : dis {0}", phrases) : t("Activer les mains libres")}
      onClick={() => toggle(!on)}
      className={cn("fixed bottom-28 left-4 z-40 flex h-11 items-center gap-2 rounded-full border border-line bg-surface px-3 shadow-lg", on ? "text-[#FF7A59]" : "text-ink-3 hover:text-ink")}
    >
      {on ? <Ear size={20} /> : <EarOff size={20} />}
      {on && <span role="status" className="text-sm font-medium">{armed ? t("{0} t’écoute…", armed) : t("Mains libres")}</span>}
    </button>
  );
}
