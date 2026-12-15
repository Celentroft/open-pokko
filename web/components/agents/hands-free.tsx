"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Ear, EarOff } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { stopSpeaking, useVoiceStatus, voiceBusy } from "@/components/agents/voice";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/feedback";
import { Tip } from "@/components/ui/tip";
import { isFarewell, isNoise, isUnfinished, matchWake } from "@/lib/wake";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// Mains libres : on dit « Hey Akali, … » et le Pok répond à voix haute. On reste alors en conversation :
// tout ce qui est dit ensuite lui est adressé, sans répéter son nom, jusqu'à « stop » ou le bouton Terminer.
// Éteint tant qu'on ne l'allume pas. Allumé, seuls les passages où quelqu'un parle sont envoyés à ton
// propre serveur de voix ; rien n'est gardé.

const KEY = "pokko-hands-free";
const ARMED_MS = 8000; // après « Hey Akali » tout seul, on a ce temps pour poser la question
const PEEK_MS = 1400; // on jette un œil au début de la phrase, pour faire venir le Pok sans attendre la fin
const HEARD_MS = 1200; // le temps de relire sa question avant d'atterrir dans le chat
const PAUSE_MS = 2000; // un silence plus court, c'est qu'on réfléchit encore
const DRAFT_MS = 5000; // phrase en suspens : on attend la suite ce temps-là avant de l'envoyer telle quelle

// Dans Pokko Nest, la fenêtre revient au premier plan. Un navigateur ne permet pas de le faire.
function toFront() {
  if ((window as any).__POKKO_NEST__) location.href = "https://nest.pokko.invalid/front";
}

let queued: { id: string; text: string } | null = null;

// Le chat dit quand le Pok travaille : on n'écoute pas pendant ce temps.
let chatBusy = false;
export const setChatBusy = (busy: boolean) => (chatBusy = busy);

type Phase = "you" | "transcribing" | "thinking" | "speaking";

// Le chat du Pok vient chercher ce qu'on lui a dit.
export function takeSpoken(id: string) {
  if (queued?.id !== id) return null;
  const { text } = queued;
  queued = null;
  return text;
}

export function HandsFree({ agents, view, onOpen, slot }: { agents: any[]; view: string; onOpen: (id: string) => void; slot: HTMLElement | null }) {
  const voice = useVoiceStatus();
  const toast = useToast();
  const [on, setOn] = useState(false);
  // Le Pok appelé : affiché en grand tant qu'il écoute, puis avec ce qu'il a compris.
  const [scene, setScene] = useState<{ id: string; heard?: string; partial?: string } | null>(null);
  const [partial, setPartial] = useState(""); // le début d'une phrase en suspens, pendant la conversation
  const cancel = useRef(() => {});
  // Le Pok avec qui on est en conversation vocale.
  const [talk, setTalk] = useState("");
  const talking = useRef("");
  const [phase, setPhase] = useState<Phase>("you");
  const meter = useRef<HTMLDivElement>(null);
  const converse = (id: string) => {
    talking.current = id;
    setTalk(id);
  };
  const stage = useRef<HTMLDivElement>(null);
  const latest = useRef({ agents, onOpen });
  latest.current = { agents, onOpen };
  const wakeable = agents.filter((a) => a.wake && !a.paused);
  const possible = voice.handsFree && wakeable.length > 0 && typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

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
    let draft = ""; // une phrase pas finie, qui attend sa suite
    let draftAt = 0;
    let voiceNow = false; // on est en train de parler
    let pending = 0; // transcriptions en cours
    let order = Promise.resolve(); // elles sont traitées dans l'ordre où les phrases ont été dites
    const hold = (text: string) => {
      draft = text;
      draftAt = Date.now();
      setPartial(text);
    };

    const leave = () => {
      armedFor = null;
      called = "";
      hold("");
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
    const say = (id: string, text: string) => {
      queued = { id, text };
      latest.current.onOpen(id);
      window.dispatchEvent(new Event("pokko-spoken"));
    };
    const deliver = (id: string, text: string) => {
      converse("");
      summon(id);
      armedFor = null;
      setScene({ id, heard: text });
      landing = setTimeout(() => {
        say(id, text);
        converse(id);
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
      const full = draft ? `${draft.replace(/(\.\.\.|…|\.)$/, "")} ${text}` : text;
      // Pas fini, ou déjà reparti à parler : on garde et on attend la suite.
      const forUs = talking.current || wake(full) || (armedFor && Date.now() < armedFor.until);
      if (forUs && !isFarewell(wake(full)?.rest ?? full) && (voiceNow || isUnfinished(full))) {
        const woken = wake(full);
        if (!talking.current) {
          if (woken) summon(woken.id);
          if (armedFor) setScene({ id: armedFor.id, partial: woken ? woken.rest : full });
        }
        return hold(full);
      }
      hold("");
      act(full);
    }

    function act(text: string) {
      const woken = wake(text);
      const current = talking.current;
      if (current) {
        const name = latest.current.agents.find((a) => a.id === current)?.name;
        if (isFarewell(woken ? woken.rest : text, name)) return converse("");
        // Appeler un autre Pok change d'interlocuteur.
        if (woken && woken.id !== current) return woken.rest ? deliver(woken.id, woken.rest) : (converse(""), summon(woken.id));
        const said = woken ? woken.rest : text;
        if (!isNoise(said)) say(current, said);
        return;
      }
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
          const blob = new Blob(mine, { type: rec.mimeType });
          pending++;
          order = order.then(() => understand(blob)).catch(() => {}).finally(() => void pending--);
        };
        rec.start(250);
        recorder = rec;
        heard = 0;
        peeked = false;
        started = quietSince = Date.now();
      };

      // On enregistre en continu pour ne pas rogner le « Hey », et on jette tant que c'est silencieux.
      timer = setInterval(() => {
        if (draft && !voiceNow && !pending && Date.now() - draftAt > DRAFT_MS) {
          const text = draft;
          hold("");
          act(text);
        }
        if (armedFor && Date.now() >= armedFor.until && !heard && !pending && !draft) leave();
        // Pas d'écoute pendant qu'un Pok travaille ou parle (il s'entendrait), ni pendant le micro du chat.
        const now: Phase = voiceBusy() ? "speaking" : chatBusy || queued ? "thinking" : pending && !voiceNow ? "transcribing" : "you";
        setPhase(now);
        // On continue d'écouter pendant la transcription : la suite de la phrase ne doit pas se perdre.
        if (now === "speaking" || now === "thinking") return (voiceNow = false), stop(false);
        if (!recorder) return start();
        analyser.getByteTimeDomainData(level);
        const loud = Math.max(...level.map((v) => Math.abs(v - 128)));
        stage.current?.style.setProperty("--level", String(Math.min(1, loud / 60)));
        meter.current?.style.setProperty("--level", String(Math.min(1, loud / 60)));
        // Une voix qui traîne (« la… ») est plus faible qu'une attaque de phrase : une fois lancé, on tend l'oreille.
        if (loud > (heard >= 3 ? 7 : 12)) {
          if (!heard++) spokeAt = Date.now();
          quietSince = Date.now();
        }
        const silence = Date.now() - quietSince;
        voiceNow = heard >= 3 && silence < 900;
        if (heard >= 3 && !peeked && !armedFor && !talking.current && Date.now() - spokeAt > PEEK_MS && silence < 500 && chunks.length) {
          peeked = true;
          peek(new Blob(chunks, { type: recorder.mimeType }));
        }
        if (heard >= 3 && (silence > PAUSE_MS || Date.now() - started > 20_000)) stop(true);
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
      converse("");
    };
  }, [on, possible]);

  // Quitter la conversation écrite avec ce Pok met fin à la conversation vocale.
  const arrived = useRef(false);
  useEffect(() => {
    if (!talk) return void (arrived.current = false);
    if (view === talk) arrived.current = true;
    else if (arrived.current) converse("");
  }, [view, talk]);

  useEffect(() => {
    if (!talk || scene) return;
    const escape = (e: KeyboardEvent) => e.key === "Escape" && (stopSpeaking(), converse(""));
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [talk, !!scene]);

  useEffect(() => {
    if (!scene) return;
    const escape = (e: KeyboardEvent) => e.key === "Escape" && cancel.current();
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [!!scene]);

  if (!possible) return null;
  const phrases = wakeable.map((a) => `« ${a.wake} »`).join(", ");
  const called = scene && agents.find((a) => a.id === scene.id);
  const partner = talk && agents.find((a) => a.id === talk);
  const STATE: Record<Phase, string> = { you: t("À toi de parler"), transcribing: t("Je transcris…"), thinking: t("Réfléchit…"), speaking: t("Parle…") };
  return (
    <>
    {partner && !called && createPortal(
      <div className="fixed left-1/2 top-3 z-[80] flex -translate-x-1/2 items-center gap-3 rounded-full border bg-surface py-1.5 pl-2 pr-2 shadow-raised motion-safe:animate-[onb-in_.3s_ease-out]" style={{ borderColor: partner.color }}>
        <div ref={meter} className="relative grid size-10 place-items-center">
          {phase === "you" && <span aria-hidden className="absolute inset-0 rounded-full border-2 transition-transform duration-150" style={{ borderColor: partner.color, transform: "scale(calc(1 + var(--level, 0) * 0.5))" }} />}
          <AgentAvatar agent={partner} size={30} mood={phase === "thinking" ? "thinking" : "available"} />
        </div>
        <div className="whitespace-nowrap text-left leading-tight">
          <div className="text-sm font-semibold">{t("Conversation avec {0}", partner.name)}</div>
          <div role="status" className="text-caption text-ink-3">{STATE[phase]}</div>
          {partial && <div className="max-w-64 truncate text-caption">« {partial}… »</div>}
        </div>
        {phase === "speaking" && <button type="button" onClick={stopSpeaking} className="rounded-full px-3 py-1.5 text-sm font-medium hover:bg-hover">{t("Couper")}</button>}
        <button type="button" onClick={() => (stopSpeaking(), converse(""))} className="rounded-full bg-hover px-3 py-1.5 text-sm font-medium">{t("Terminer")}</button>
      </div>,
      document.body,
    )}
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
        {scene.partial && <p className="max-w-xl text-xl text-ink-3">« {scene.partial}… »</p>}
        {scene.heard && <p className="max-w-xl text-xl text-ink-2 motion-safe:animate-[onb-in_.3s_ease-out]">« {scene.heard} »</p>}
        <p className="text-sm text-ink-3">{t("Échap ou clic pour annuler")}</p>
      </div>,
      document.body,
    )}
    {/* Le bouton vit dans le pied du roster. */}
    {slot && createPortal(
      <Tip label={on ? t("Mains libres : dis {0}", phrases) : t("Activer les mains libres")}>
        <Button variant="ghost" icon size="sm" aria-pressed={on} aria-label={on ? t("Couper les mains libres") : t("Activer les mains libres")} onClick={() => toggle(!on)} className={cn(on && "bg-active text-foreground")}>
          {on ? <Ear size={17} /> : <EarOff size={17} />}
        </Button>
      </Tip>,
      slot,
    )}
    </>
  );
}
