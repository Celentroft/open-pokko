"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Dices, Equal, Send, Square, Swords, Trash2, Trophy, UserRoundCheck } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { Markdown } from "@/components/beautiful-ui/streaming-text";
import { ModelIcon } from "@/components/brand/services";
import { Button, Spinner } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { EmptyState } from "@/components/ui/empty-state";
import { Menu } from "@/components/ui/menu";
import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/client";
import { fromServer, language, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// L'arène : deux modèles répondent à la même question, côte à côte. À l'aveugle, on ne sait pas lequel est
// lequel avant d'avoir voté. Chaque vote fait bouger un classement Elo, gardé sur le serveur (lib/server/arena.ts).

type Contender = { provider: string; name: string; kind: string; model: string };
type Winner = "a" | "b" | "tie";
type State = "waiting" | "thinking" | "writing" | "done" | "error" | "stopped";
type Side = { text: string; reasoning: string; state: State; error?: string; stats?: { ms: number; first: number; tokens: number; speed: number } };
type Duel = { a: Contender; b: Contender; voted?: Winner | "skip"; deltas?: { a: number; b: number } };

const RANDOM = "random";
const SIDES = ["a", "b"] as const;
const keyOf = (c: { provider: string; model: string }) => `${c.provider}::${c.model}`;
const short = (model: string) => String(model).split("/").pop();
const bare = (c: Contender) => ({ provider: c.provider, model: c.model });
const fresh = (): Side => ({ text: "", reasoning: "", state: "waiting" });
const secs = (ms: number) => `${(ms / 1000).toLocaleString(language(), { maximumFractionDigits: 1 })} s`;
const any = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

// Des questions pour démarrer : du raisonnement, de la pédagogie, du code, de l'écriture.
const IDEAS = [
  { label: t("Énigme"), text: t("Un escargot monte un mur de 10 m. Le jour il grimpe de 3 m, la nuit il glisse de 2 m. Combien de jours lui faut-il pour arriver en haut ?") },
  { label: t("Expliquer"), text: t("Explique la récursivité à un enfant de 8 ans, en cinq phrases au plus.") },
  { label: t("Code"), text: t("Écris une fonction JavaScript qui dit si une phrase est un palindrome, en ignorant les espaces, les accents et la ponctuation. Ajoute trois tests.") },
  { label: t("Écriture"), text: t("Écris un haïku sur un lundi matin.") },
];

// Choisit les deux modèles : ceux demandés, sinon au hasard, jamais deux fois le même.
function draw(list: Contender[], pick: { a: string; b: string }): [Contender, Contender] | null {
  const chosen = (key: string) => (key === RANDOM ? undefined : list.find((c) => keyOf(c) === key));
  let a = chosen(pick.a);
  let b = chosen(pick.b);
  if (!a) a = any(list.filter((c) => !b || keyOf(c) !== keyOf(b)));
  if (!b) b = any(list.filter((c) => keyOf(c) !== keyOf(a)));
  return a && b && keyOf(a) !== keyOf(b) ? [a, b] : null;
}

// Les Poks qui répondent déjà avec ce modèle de ce fournisseur.
const usedBy = (agents: any[], c: { provider: string; model: string }) => agents.filter((a) => a.provider === c.provider && a.model === c.model);

// Ce que fait l'Arène, en trois gestes : montré tant qu'aucun duel n'a eu lieu.
const STEPS = [
  { title: t("Pose une question"), text: t("Une vraie, de celles que tu poses à tes Poks. Deux modèles y répondent en même temps.") },
  { title: t("Vote à l’aveugle"), text: t("Tu ne sais pas qui est qui : tu juges la réponse, pas la marque. Le classement se construit vote après vote.") },
  { title: t("Donne le gagnant à un Pok"), text: t("Il répond désormais avec ce modèle. Si son fournisseur tombe, le fournisseur actif prend le relais.") },
];

function Steps() {
  return (
    <ol className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {STEPS.map((s, i) => (
        <li key={s.title} className="rounded-[14px] p-4 ring-1 ring-border">
          <span className="flex items-center gap-2 text-ui font-semibold">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-accent text-caption">{i + 1}</span>
            {s.title}
          </span>
          <p className="mt-1.5 text-caption text-ink-2">{s.text}</p>
        </li>
      ))}
    </ol>
  );
}

// Le gagnant devient le cerveau d'un Pok : ce fournisseur passe devant pour lui, avec ce modèle.
function GiveTo({ contender, agents, onAssign, big }: { contender: { provider: string; model: string }; agents: any[]; onAssign: (agent: any, c: { provider: string; model: string }) => void; big?: boolean }) {
  if (!agents.length) return null;
  return (
    <Menu
      label={t("Donner à un Pok")}
      width={220}
      items={[{ heading: t("Répond avec ce modèle") }, ...agents.map((a) => ({ label: a.name, checked: usedBy([a], contender).length > 0, onSelect: () => onAssign(a, contender) }))]}
      trigger={
        big ? (
          <Button variant="primary">
            <UserRoundCheck size={15} /> {t("Donner à un Pok")}
          </Button>
        ) : (
          <button type="button" className="flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-caption font-medium text-ink-2 ring-1 ring-border hover:bg-accent hover:text-foreground">
            <UserRoundCheck size={13} /> {t("Donner à un Pok")}
          </button>
        )
      }
    />
  );
}

// `stamp` change quand un fournisseur ou ses modèles changent : la liste des concurrents est alors relue.
export function Arena({ admin, agents, stamp, onAssign }: { admin: boolean; agents: any[]; stamp: string; onAssign: (agent: any, c: { provider: string; model: string }) => void }) {
  const [list, setList] = useState<Contender[] | null>(null);
  const [standings, setStandings] = useState<any[]>([]);
  const [pick, setPick] = useState({ a: RANDOM, b: RANDOM });
  const [blind, setBlind] = useState(true);
  const [prompt, setPrompt] = useState("");
  const [duel, setDuel] = useState<Duel | null>(null);
  const [sides, setSides] = useState<Record<"a" | "b", Side>>({ a: fresh(), b: fresh() });
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    api("arena")
      .then((json) => {
        setList(json.contenders);
        setStandings(json.standings);
      })
      .catch((e) => setError(e.message));
  }, [stamp]);
  useEffect(() => () => abort.current?.abort(), []);

  const finished = duel && !running && SIDES.every((s) => sides[s].state === "done");
  const canVote = finished && !duel.voted;
  const revealed = !blind || !!duel?.voted;

  async function start() {
    const text = prompt.trim();
    if (!list || !text || running) return;
    const drawn = draw(list, pick);
    if (!drawn) return setError(t("Choisis deux modèles différents."));
    // À l'aveugle, la place à gauche ou à droite ne doit rien trahir.
    const [a, b] = blind && Math.random() < 0.5 ? [drawn[1], drawn[0]] : drawn;
    const controller = new AbortController();
    abort.current = controller;
    const live = { a: fresh(), b: fresh() };
    setDuel({ a, b });
    setSides({ a: fresh(), b: fresh() });
    setError("");
    setRunning(true);
    // Des dizaines de morceaux par seconde : l'écran suit par paquets.
    let timer: ReturnType<typeof setTimeout> | null = null;
    const paint = () => {
      timer = null;
      setSides({ a: { ...live.a }, b: { ...live.b } });
    };
    try {
      const response = await fetch("/api/arena", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ a: bare(a), b: bare(b), prompt: text }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const json = await response.json().catch(() => ({}));
        throw new Error(fromServer(json.error || "Action impossible. Vérifie que le serveur tourne, puis réessaie."));
      }
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let rest = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        rest += value;
        const lines = rest.split("\n");
        rest = lines.pop();
        for (const line of lines) {
          if (!line.trim()) continue;
          const event = JSON.parse(line);
          const side = live[event.side];
          if (!side) continue;
          if (event.type === "text") {
            side.text += event.text;
            side.state = "writing";
          } else if (event.type === "reasoning") {
            side.reasoning += event.text;
            if (side.state === "waiting") side.state = "thinking";
          } else if (event.type === "done") {
            side.state = "done";
            side.stats = { ms: event.ms, first: event.first, tokens: event.tokens, speed: event.speed };
          } else if (event.type === "error") {
            side.state = "error";
            side.error = fromServer(event.message);
          }
        }
        timer ??= setTimeout(paint, 50);
      }
    } catch (e) {
      if (e.name !== "AbortError") setError(e.message);
    } finally {
      for (const side of [live.a, live.b]) if (!["done", "error"].includes(side.state)) side.state = "stopped";
      if (timer) clearTimeout(timer);
      paint();
      setRunning(false);
      abort.current = null;
    }
  }

  async function cast(winner: Winner | "skip") {
    if (!duel || duel.voted) return;
    if (winner === "skip") return setDuel({ ...duel, voted: "skip" });
    try {
      const json = await api("arena", "PUT", { a: bare(duel.a), b: bare(duel.b), winner });
      setDuel({ ...duel, voted: winner, deltas: json.deltas });
      setStandings(json.standings);
    } catch (e) {
      setError(e.message);
    }
  }

  async function reset() {
    if (!window.confirm(t("Effacer le classement de l’arène ? Les votes de tout le monde repartent de zéro."))) return;
    const json = await api("arena", "DELETE").catch((e) => (setError(e.message), null));
    if (json) setStandings(json.standings);
  }

  // Au clavier : ← pour A, → pour B, ↓ ou = pour l'égalité.
  const castRef = useRef(cast);
  castRef.current = cast;
  useEffect(() => {
    if (!canVote) return;
    const onKey = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement)?.closest?.("input, textarea, [contenteditable]")) return;
      const winner = { ArrowLeft: "a", ArrowRight: "b", ArrowDown: "tie", "=": "tie" }[event.key] as Winner | undefined;
      if (!winner) return;
      event.preventDefault();
      castRef.current(winner);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canVote]);

  const options = [
    { value: RANDOM, label: t("Au hasard"), lead: <Dices size={14} className="text-ink-3" /> },
    ...(list ?? []).map((c) => ({ value: keyOf(c), label: short(c.model), hint: c.name, lead: <ModelIcon model={c.model} provider={{ name: c.name }} size={14} /> })),
  ];

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border px-5 max-md:hidden">
        <h1 className="flex-1 text-ui font-semibold">{t("Arène")}</h1>
        <label className="flex items-center gap-2 text-caption text-ink-2">
          {t("À l’aveugle")}
          <Switch checked={blind} onChange={setBlind} disabled={running} />
        </label>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-5xl flex-col gap-8 px-5 py-8 max-sm:px-3">
          {list && list.length < 2 ? (
            <EmptyState icon={Swords} title={t("Il faut au moins deux modèles")}>
              {t("Branche un fournisseur qui propose plusieurs modèles, ou un deuxième fournisseur, dans Réglages → Fournisseurs IA.")}
            </EmptyState>
          ) : (
            <>
              <section className="rounded-[18px] bg-surface/60 p-5 ring-1 ring-border">
                {!duel && !standings.length ? (
                  <div className="mb-5">
                    <h2 className="text-title font-semibold">{t("Quel modèle mérite tes Poks ?")}</h2>
                    <p className="mb-4 mt-1 max-w-2xl text-caption text-ink-2">{t("Les benchmarks ne posent pas tes questions. Ici, tu compares les modèles branchés sur ce que tu leur demandes vraiment.")}</p>
                    <Steps />
                  </div>
                ) : (
                  <p className="mb-4 max-w-2xl text-caption text-ink-2">
                    {t("Pose la même question à deux modèles. À l’aveugle, tu découvres qui est qui après avoir voté : le classement dit lequel répond le mieux à tes questions, pas à celles d’un benchmark.")}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <Combobox className="min-w-0 flex-1 basis-56" value={pick.a} onChange={(a) => setPick((p) => ({ ...p, a }))} options={options} disabled={!list || running} />
                  <Swords size={16} className="shrink-0 text-ink-3" aria-label={t("contre")} />
                  <Combobox className="min-w-0 flex-1 basis-56" value={pick.b} onChange={(b) => setPick((p) => ({ ...p, b }))} options={options} disabled={!list || running} />
                </div>
                <textarea
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      start();
                    }
                  }}
                  rows={3}
                  maxLength={8000}
                  placeholder={t("Ta question pour les deux modèles…")}
                  aria-label={t("Question")}
                  className="mt-3 w-full resize-y rounded-[12px] bg-background/60 px-3.5 py-3 text-ui outline-none ring-1 ring-border placeholder:text-ink-3 focus-visible:ring-2 focus-visible:ring-ring"
                />
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {IDEAS.map((idea) => (
                    <button key={idea.label} type="button" onClick={() => setPrompt(idea.text)} disabled={running} className="h-7 rounded-full px-3 text-caption text-ink-2 ring-1 ring-border hover:bg-accent hover:text-foreground disabled:opacity-45">
                      {idea.label}
                    </button>
                  ))}
                  <span className="flex-1" />
                  <label className="flex items-center gap-2 text-caption text-ink-2 md:hidden">
                    {t("À l’aveugle")}
                    <Switch checked={blind} onChange={setBlind} disabled={running} />
                  </label>
                  {running ? (
                    <Button variant="secondary" onClick={() => abort.current?.abort()}>
                      <Square size={14} /> {t("Arrêter")}
                    </Button>
                  ) : (
                    <Button variant="primary" onClick={start} disabled={!list || !prompt.trim()}>
                      <Send size={14} /> {t("Lancer le duel")}
                    </Button>
                  )}
                </div>
                {error && <p className="mt-3 text-caption text-destructive" role="alert">{error}</p>}
              </section>

              {duel && (
                <section aria-live="polite">
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {SIDES.map((s) => (
                      <Panel key={s} letter={s.toUpperCase()} contender={duel[s]} side={sides[s]} revealed={revealed} delta={duel.deltas?.[s]} won={duel.voted === s} give={revealed && <GiveTo contender={duel[s]} agents={agents} onAssign={onAssign} />} />
                    ))}
                  </div>
                  {canVote && (
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      <Button variant="secondary" onClick={() => cast("a")}>
                        <ArrowLeft size={14} /> {t("A est meilleur")}
                      </Button>
                      <Button variant="secondary" onClick={() => cast("tie")}>
                        <Equal size={14} /> {t("Égalité")}
                      </Button>
                      <Button variant="secondary" onClick={() => cast("b")}>
                        {t("B est meilleur")} <ArrowRight size={14} />
                      </Button>
                      {blind && (
                        <Button variant="ghost" size="sm" onClick={() => cast("skip")}>
                          {t("Révéler sans voter")}
                        </Button>
                      )}
                    </div>
                  )}
                  {canVote && <p className="mt-2 text-center text-micro text-ink-3 max-md:hidden">{t("Au clavier : ← pour A, → pour B, ↓ pour l’égalité.")}</p>}
                  {(duel.voted === "a" || duel.voted === "b") && (
                    <div className="mt-4 flex flex-wrap items-center gap-4 rounded-[16px] bg-surface/60 p-4 ring-1 ring-border">
                      <Trophy size={22} className="shrink-0 text-ink-3" aria-hidden />
                      <div className="min-w-0 flex-1 basis-60">
                        <p className="text-ui font-semibold">{t("{0} ({1}) remporte le duel", short(duel[duel.voted].model), duel[duel.voted].name)}</p>
                        <p className="text-caption text-ink-2">
                          {agents.length
                            ? usedBy(agents, duel[duel.voted]).length
                              ? t("Déjà utilisé par {0}. Donne-le à d’autres Poks, ou lance un autre duel pour confirmer.", usedBy(agents, duel[duel.voted]).map((a) => a.name).join(", "))
                              : t("Donne-le à un Pok : il répondra avec ce modèle dès son prochain message.")
                            : t("Crée un Pok pour lui donner ce modèle.")}
                        </p>
                      </div>
                      <GiveTo big contender={duel[duel.voted]} agents={agents} onAssign={onAssign} />
                    </div>
                  )}
                </section>
              )}

              <section>
                <div className="mb-3 flex items-baseline justify-between gap-3">
                  <h2 className="text-ui font-semibold">{t("Classement")}</h2>
                  {admin && standings.length > 0 && (
                    <Button variant="ghost" size="sm" onClick={reset}>
                      <Trash2 size={13} /> {t("Remettre à zéro")}
                    </Button>
                  )}
                </div>
                {standings.length ? (
                  <div className="overflow-x-auto rounded-[14px] ring-1 ring-border">
                    <table className="w-full text-ui">
                      <thead className="text-left text-micro uppercase tracking-wide text-ink-3">
                        <tr className="border-b border-border">
                          <th className="w-10 px-3 py-2 font-semibold">#</th>
                          <th className="px-3 py-2 font-semibold">{t("Modèle")}</th>
                          <th className="px-3 py-2 text-right font-semibold">Elo</th>
                          <th className="px-3 py-2 text-right font-semibold" title={t("Victoires – égalités – défaites")}>{t("V – É – D")}</th>
                          <th className="px-3 py-2 text-right font-semibold max-sm:hidden">{t("Vitesse")}</th>
                          <th className="px-3 py-2 text-right font-semibold max-sm:hidden">{t("1er mot")}</th>
                          <th className="px-3 py-2"><span className="sr-only">{t("Poks")}</span></th>
                        </tr>
                      </thead>
                      <tbody>
                        {standings.map((r, i) => (
                          <tr key={keyOf(r)} className="border-b border-border last:border-0">
                            <td className="px-3 py-2.5 tabular-nums text-ink-3">{i + 1}</td>
                            <td className="px-3 py-2.5">
                              <span className="flex min-w-0 items-center gap-2">
                                <ModelIcon model={r.model} provider={{ name: r.name }} />
                                <span className="flex min-w-0 flex-col">
                                  <span className="whitespace-nowrap font-medium">{short(r.model)}</span>
                                  <span className="truncate text-micro text-ink-3">{r.name}</span>
                                </span>
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{r.elo}</td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-ink-2">{r.wins} – {r.ties} – {r.losses}</td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-ink-2 max-sm:hidden">{r.runs ? `${Math.round(r.speed)} tok/s` : "–"}</td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-ink-2 max-sm:hidden">{r.runs ? secs(r.first) : "–"}</td>
                            <td className="px-3 py-2.5">
                              <span className="flex items-center justify-end gap-2">
                                <span className="flex -space-x-1.5" title={usedBy(agents, r).map((a) => a.name).join(", ")}>
                                  {usedBy(agents, r).slice(0, 4).map((a) => <AgentAvatar key={a.id} agent={a} size={20} />)}
                                </span>
                                <GiveTo contender={r} agents={agents} onAssign={onAssign} />
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-ui text-ink-3">{t("Pas encore de vote. Lance un duel, puis choisis la meilleure réponse.")}</p>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Panel({ letter, contender, side, revealed, delta, won, give }: { letter: string; contender: Contender; side: Side; revealed: boolean; delta?: number; won: boolean; give?: React.ReactNode }) {
  const status =
    side.state === "waiting" ? t("Attend le modèle…")
    : side.state === "thinking" ? t("Réfléchit…")
    : side.state === "writing" ? t("Écrit…")
    : side.state === "stopped" ? t("Arrêté")
    : side.state === "error" ? t("Erreur")
    : side.stats ? `${t("1er mot {0}", secs(side.stats.first))} · ${Math.round(side.stats.speed)} tok/s · ${secs(side.stats.ms)}`
    : "";
  return (
    <article className={cn("flex min-w-0 flex-col rounded-[16px] bg-surface/60 ring-1 ring-border transition-shadow", won && "ring-2 ring-primary")}>
      <header className="flex min-h-12 items-center gap-2.5 border-b border-border px-4 py-2">
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-accent text-caption font-semibold">{letter}</span>
        {revealed ? (
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <ModelIcon model={contender.model} provider={{ name: contender.name }} />
            <span className="min-w-0 truncate text-ui font-semibold">{short(contender.model)}</span>
            <span className="min-w-0 shrink-[4] truncate text-caption text-ink-3">{contender.name}</span>
          </span>
        ) : (
          <span className="flex-1 text-ui font-semibold">{t("Modèle {0}", letter)}</span>
        )}
        {delta !== undefined && (
          <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-caption font-semibold tabular-nums", delta > 0 ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" : delta < 0 ? "bg-destructive/12 text-destructive" : "bg-accent text-ink-2")}>
            {delta > 0 ? `+${delta}` : delta}
          </span>
        )}
        {give}
      </header>
      <div className="flex items-center gap-1.5 px-4 pt-2.5 text-micro text-ink-3">
        {["waiting", "thinking", "writing"].includes(side.state) && <Spinner size={11} />}
        <span className="truncate tabular-nums">{status}</span>
      </div>
      <div className="min-h-32 px-4 pb-4 pt-2">
        {side.reasoning && (
          <details className="mb-3 rounded-[10px] bg-background/60 px-3 py-2 ring-1 ring-border">
            <summary className="cursor-pointer text-caption text-ink-2">{t("Réflexion · {0} caractères", side.reasoning.length.toLocaleString(language()))}</summary>
            <p className="mt-2 max-h-60 overflow-y-auto whitespace-pre-wrap text-caption text-ink-3">{side.reasoning}</p>
          </details>
        )}
        {side.text && <Markdown text={side.text} streaming={side.state === "writing"} />}
        {side.error && <p className="text-caption text-destructive">{side.error}</p>}
      </div>
    </article>
  );
}
