"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Ear, EarOff } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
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
const PEEK_MS = 1400; // on jette un œil au début de la phrase, pour faire venir le Pok sans attendre la fin
const HEARD_MS = 1200; // le temps de relire sa question avant d'atterrir dans le chat

// Dans Pokko Nest, la fenêtre revient au premier plan. Un navigateur ne permet pas de le faire.
function toFront() {
  if ((window as any).__POKKO_NEST__) location.href = "https://nest.pokko.invalid/front";
}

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
  // Le Pok appelé : affiché en grand tant qu'il écoute, puis avec ce qu'il a compris.
  const [scene, setScene] = useState<{ id: string; heard?: string } | null>(null);
  const cancel = useRef(() => {});
  const stage = useRef<HTMLDivElement>(null);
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

    let landing: ReturnType<typeof setTimeout>;
    let called = ""; // le Pok déjà à l'écran

    const leave = () => {
      armedFor = null;
      called = "";
      clearTimeout(landing);
      setScene(null);
    };
    cancel.current = leave;
    const summon = (id: string) => {
      armedFor = { id, until: Date.now() + ARMED_MS };
      if (called === id) return;
      called = id;
      setScene({ id });
      toFront();
    };
    const deliver = (id: string, text: string) => {
      summon(id);
      armedFor = null;
      setScene({ id, heard: text });
      landing = setTimeout(() => {
        queued = { id, text };
        latest.current.onOpen(id);
        window.dispatchEvent(new Event("pokko-spoken"));
        leave();
      }, HEARD_MS);
    };

    async function transcribe(blob: Blob, quick = false) {
      const response = await fetch(`/api/voice/listen${quick ? "?quick" : ""}`, { method: "POST", headers: { "Content-Type": blob.type }, body: blob }).catch(() => null);
      return response?.ok ? String((await response.json()).text ?? "") : "";
    }
    const wake = (text: string) => matchWake(text, latest.current.agents.filter((a) => a.wake && !a.paused));

    async function peek(blob: Blob) {
      const woken = wake(await transcribe(blob, true));
      if (!over && woken && !queued) summon(woken.id);
    }

    async function understand(blob: Blob) {
      const text = await transcribe(blob);
      if (over || !text) return;
      const woken = wake(text);
      if (woken?.rest) return deliver(woken.id, woken.rest);
      if (woken) return summon(woken.id);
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
      let spokeAt = 0;
      let peeked = false;
      let chunks: Blob[] = [];

      const stop = (keep: boolean) => {
        const current = recorder;
        recorder = null;
        if (!current || current.state !== "recording") return;
        if (!keep) current.ondataavailable = current.onstop = null;
        current.stop();
      };
      const start = () => {
        const mine: Blob[] = (chunks = []);
        const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
        rec.ondataavailable = (e) => e.data.size && mine.push(e.data);
        rec.onstop = () => {
          working = true;
          understand(new Blob(mine, { type: rec.mimeType })).finally(() => (working = false));
        };
        rec.start(250);
        recorder = rec;
        heard = 0;
        peeked = false;
        started = quietSince = Date.now();
      };

      // On enregistre en continu pour ne pas rogner le « Hey », et on jette tant que c'est silencieux.
      timer = setInterval(() => {
        if (armedFor && Date.now() >= armedFor.until && !heard && !working) leave();
        // Pas d'écoute pendant qu'un Pok parle (il s'entendrait) ni pendant le micro du chat.
        if (voiceBusy() || working) return stop(false);
        if (!recorder) return start();
        analyser.getByteTimeDomainData(level);
        const loud = Math.max(...level.map((v) => Math.abs(v - 128)));
        stage.current?.style.setProperty("--level", String(Math.min(1, loud / 60)));
        if (loud > 12) {
          if (!heard++) spokeAt = Date.now();
          quietSince = Date.now();
        }
        const silence = Date.now() - quietSince;
        if (heard >= 3 && !peeked && !armedFor && Date.now() - spokeAt > PEEK_MS && silence < 500 && chunks.length) {
          peeked = true;
          peek(new Blob(chunks, { type: recorder.mimeType }));
        }
        if (heard >= 3 && (silence > 1100 || Date.now() - started > 20_000)) stop(true);
        else if (silence > 3000 && Date.now() - started > 4000) stop(false); // rien que du silence (ou un clic)
      }, 100);
    })();

    return () => {
      over = true;
      clearInterval(timer);
      clearTimeout(landing);
      stream?.getTracks().forEach((track) => track.stop());
      context?.close().catch(() => {});
      setScene(null);
    };
  }, [on, possible]);

  useEffect(() => {
    if (!scene) return;
    const escape = (e: KeyboardEvent) => e.key === "Escape" && cancel.current();
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [!!scene]);

  if (!possible) return null;
  const phrases = wakeable.map((a) => `« ${a.wake} »`).join(", ");
  const called = scene && agents.find((a) => a.id === scene.id);
  return (
    <>
    {called && createPortal(
      <div ref={stage} role="dialog" aria-label={t("{0} t’écoute…", called.name)} onClick={() => cancel.current()} className="fixed inset-0 z-[90] flex flex-col items-center justify-center gap-8 bg-surface/85 px-6 text-center backdrop-blur-md motion-safe:animate-[onb-in_.35s_ease-out]">
        <div className="relative grid place-items-center motion-safe:animate-[hop_.5s_cubic-bezier(.3,1.4,.5,1)]">
          {/* Les anneaux suivent ta voix. */}
          {!scene.heard && [0, 1, 2].map((n) => (
            <span key={n} aria-hidden className="absolute size-[190px] rounded-full border-2 transition-transform duration-150 ease-out" style={{ borderColor: called.color, opacity: 0.55 - n * 0.16, transform: `scale(calc(${1 + n * 0.22} + var(--level, 0) * ${0.18 + n * 0.14}))` }} />
          ))}
          <AgentAvatar agent={called} size={180} mood={scene.heard ? "thinking" : "available"} />
        </div>
        <p role="status" className="text-2xl font-semibold">{scene.heard ? called.name : t("{0} t’écoute…", called.name)}</p>
        {scene.heard && <p className="max-w-xl text-xl text-ink-2 motion-safe:animate-[onb-in_.3s_ease-out]">« {scene.heard} »</p>}
        <p className="text-sm text-ink-3">{t("Échap ou clic pour annuler")}</p>
      </div>,
      document.body,
    )}
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? t("Couper les mains libres") : t("Activer les mains libres")}
      title={on ? t("Mains libres : dis {0}", phrases) : t("Activer les mains libres")}
      onClick={() => toggle(!on)}
      className={cn("fixed bottom-28 left-4 z-40 grid size-11 place-items-center rounded-full border bg-surface shadow-lg", on ? "border-[#FF7A59] text-[#FF7A59]" : "border-line text-ink-3 hover:text-ink")}
    >
      {on ? <Ear size={20} /> : <EarOff size={20} />}
    </button>
    </>
  );
}
