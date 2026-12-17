"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, Command, Paperclip, Plus, Square } from "lucide-react";
import { UserAvatar } from "@/components/settings/user-avatar";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { Attachments } from "@/components/agents/attachments";
import { MicButton } from "@/components/agents/voice";
import { MentionMirror } from "@/components/agents/mention";
import { Button } from "@/components/ui/button";
import { Menu, type MenuItem } from "@/components/ui/menu";
import { usePref } from "@/lib/hooks";
import { cn } from "@/lib/utils";
import { splitMentions } from "@/lib/mentions";
import { t } from "@/lib/i18n";

// Le dernier @mot ou /mot en cours de frappe.
function parseToken(draft) {
  const match = /(^|\s)([@/])([\p{L}\p{N}_-]*)$/u.exec(draft);
  return match ? { kind: match[2] === "@" ? "at" : "slash", query: match[3].toLowerCase(), start: match.index + match[1].length } : null;
}

const MENU = "absolute z-20 rounded-card bg-surface p-1 shadow-raised";
const POP = { animation: "pop-in 160ms var(--ease-out) both" };

// Zone de saisie : « + » pour joindre ou lancer quelque chose, « @ » pour citer un Pok, « / » pour une commande.
// À droite, le micro quand elle est vide, l'envoi dès qu'on tape.
// Le brouillon est contrôlé par le parent : il survit à une erreur d'envoi et au changement d'agent.
export function PromptBar({ placeholder, sources, commands, busy, onSend, onStop, draft, onDraft, autoFocus, files = [], onFiles, onRemoveFile, onVoice, onEditCommands, actions = [] }: { onEditCommands?: () => void; onVoice?: (text: string) => void; actions?: MenuItem[]; files?: any[]; onFiles?: (files: File[]) => void; onRemoveFile?: (index: number) => void; placeholder?: any; sources?: any; commands?: any; busy?: any; onSend?: (...args: any[]) => any; onStop?: (...args: any[]) => any; draft?: any; onDraft?: (...args: any[]) => any; autoFocus?: any }) {
  // « Entrée » envoie, ou seulement « Ctrl/⌘ + Entrée » (Réglages → Général).
  const [sendKey] = usePref<"enter" | "mod">("pokko-send-key", "enter");
  const [dismissed, setDismissed] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef(null);
  const listId = useId();

  const token = dismissed ? null : parseToken(draft);
  const menu = token?.kind ?? null;
  const query = token?.query ?? "";
  const rows =
    menu === "at" ? sources.filter((s) => s.name.toLowerCase().includes(query)) : menu === "slash" ? commands.filter((c) => c.name.slice(1).startsWith(query)) : [];
  const index = Math.min(active, Math.max(0, rows.length - 1));
  const canSend = (draft.trim().length > 0 || files.length > 0) && !busy;
  const picker = useRef<HTMLInputElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  // Seuls les Poks se colorent ; si le texte n'en cite aucun, le champ reste un champ ordinaire.
  const peerList = useMemo(() => (sources ?? []).filter((s) => s.peer).map((s) => s.peer), [sources]);
  const colored = useMemo(() => peerList.length > 0 && splitMentions(draft, peerList).some((p) => p.agent), [draft, peerList]);

  useLayoutEffect(() => {
    const el = input.current;
    el.style.height = "0px";
    const height = el.scrollHeight;
    el.style.height = `${Math.min(Math.max(height, 36), 200)}px`;
    el.style.overflowY = height > 200 ? "auto" : "hidden";
  }, [draft]);

  useEffect(() => {
    if (menu) document.getElementById(`${listId}-${index}`)?.scrollIntoView({ block: "nearest" });
  }, [menu, index, listId]);

  useEffect(() => {
    if (autoFocus && window.matchMedia("(pointer: fine)").matches) input.current?.focus();
  }, [autoFocus]);

  function pick(row) {
    const before = token ? draft.slice(0, token.start) : draft && `${draft.trimEnd()} `;
    onDraft(menu === "at" ? `${before}@${row.name} ` : `${row.prompt}`);
    setActive(0);
    input.current.focus();
  }

  function send() {
    if (!canSend) return;
    onSend(draft.trim());
  }

  function onKeyDown(e) {
    if (menu && rows.length) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        return setActive((index + (e.key === "ArrowDown" ? 1 : rows.length - 1)) % rows.length);
      }
      if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") {
        e.preventDefault();
        return pick(rows[index]);
      }
    }
    if (e.key === "Escape") {
      if (menu) e.stopPropagation();
      setDismissed(true);
    } else if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && (sendKey === "enter" || e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      send();
    }
  }

  const button = "grid size-9 shrink-0 place-items-center rounded-full bg-brand text-brand-foreground transition-[transform,opacity] duration-150 active:scale-95";
  const peers = menu === "at" ? rows.filter((r) => r.peer) : [];
  const data = menu === "at" ? rows.filter((r) => !r.peer) : rows;
  const optionId = (i) => `${listId}-${i}`;

  const option = (row, i) => {
    const Icon = row.icon ?? Command;
    return (
      <div
        key={row.name}
        id={optionId(i)}
        role="option"
        aria-selected={i === index}
        onMouseDown={(e) => e.preventDefault()}
        onMouseEnter={() => setActive(i)}
        onClick={() => pick(row)}
        className={cn("flex h-9 cursor-pointer items-center gap-2.5 rounded-chip px-2", i === index && "bg-hover")}
      >
        {row.peer?.human ? <UserAvatar user={row.peer} size={18} /> : row.peer ? <AgentAvatar agent={row.peer} size={18} className="shrink-0" /> : <Icon size={16} className="shrink-0 text-ink-3" />}
        <span className="shrink-0 text-ui font-medium text-ink">{row.name}</span>
        <span className="min-w-0 flex-1 truncate text-caption text-ink-3">{row.desc}</span>
      </div>
    );
  };

  return (
    <div className="bui relative w-full">
      {menu && (
        <div id={listId} role="listbox" aria-label={menu === "at" ? t("Poks") : t("Commandes")} className={`${MENU} inset-x-0 bottom-full mb-2 max-h-[min(60vh,420px)] overflow-y-auto`} style={{ ...POP, transformOrigin: "bottom center" }}>
          {peers.length > 0 && (
            <>
              <div className="px-2 pb-1 pt-1.5 text-micro font-medium text-ink-3">{t("Poks")}</div>
              {peers.map((row) => option(row, rows.indexOf(row)))}
            </>
          )}
          {data.length > 0 && menu === "at" && <div className="px-2 pb-1 pt-2 text-micro font-medium text-ink-3">{t("Tout le monde")}</div>}
          {data.map((row) => option(row, rows.indexOf(row)))}
          {!rows.length && <div className="flex h-9 items-center px-2 text-ui text-ink-3">{t("Aucun résultat pour «")} {query} »</div>}
          <div className="mt-1 flex items-center gap-3 border-t border-line px-2 pb-1 pt-1.5 text-micro text-ink-3">
            <span className="flex-1">{menu === "at" ? t("Poks à consulter") : onEditCommands ? <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onEditCommands} className="rounded-chip hover:text-foreground">{t("Mes raccourcis…")}</button> : t("Commandes rapides")}</span>
            <span className="hidden items-center gap-1 sm:flex"><kbd className="kbd">↑</kbd><kbd className="kbd">↓</kbd> {t("naviguer")}</span>
            <span className="hidden items-center gap-1 sm:flex"><kbd className="kbd">↵</kbd> {t("choisir")}</span>
          </div>
        </div>
      )}
      {files.length > 0 && <div className="mb-2"><Attachments files={files} onRemove={onRemoveFile} /></div>}
      <div className="flex items-end gap-1.5 rounded-composer border border-input bg-surface p-[5px] transition-colors focus-within:border-border-strong">
        {onFiles && (
          <>
            <input
              ref={picker}
              type="file"
              multiple
              hidden
              onChange={(e) => {
                onFiles(Array.from(e.target.files));
                e.target.value = "";
                input.current.focus();
              }}
            />
            <Menu
              label={t("Ajouter")}
              side="top"
              align="start"
              width={250}
              items={[{ label: t("Joindre un fichier"), icon: Paperclip, onSelect: () => picker.current.click() }, ...actions]}
              trigger={<Button variant="ghost" icon aria-label={t("Ajouter")} className="bg-muted pointer-coarse:size-9"><Plus size={18} /></Button>}
            />
          </>
        )}
        <div className="relative min-w-0 flex-1">
        {colored && (
          <div ref={mirror} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden whitespace-pre-wrap px-1.5 py-[7px] text-body max-sm:text-[16px] text-ink [overflow-wrap:anywhere]">
            <MentionMirror text={draft} agents={peerList} />
          </div>
        )}
        <textarea
          ref={input}
          onScroll={(e) => { if (mirror.current) mirror.current.scrollTop = e.currentTarget.scrollTop; }}
          rows={1}
          onPaste={(e) => {
            const pasted = Array.from(e.clipboardData.files);
            if (!pasted.length || !onFiles) return;
            e.preventDefault();
            onFiles(pasted);
          }}
          value={draft}
          onChange={(e) => {
            onDraft(e.target.value);
            setDismissed(false);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          aria-label={placeholder}
          role={menu ? "combobox" : undefined}
          aria-expanded={menu ? true : undefined}
          aria-controls={menu ? listId : undefined}
          aria-activedescendant={menu && rows.length ? optionId(index) : undefined}
          className={cn("relative block w-full resize-none bg-transparent px-1.5 py-[7px] text-body max-sm:text-[16px] text-ink outline-none [overflow-wrap:anywhere] placeholder:text-ink-3", colored && "text-transparent caret-ink")}
        />
        </div>
        {busy ? (
          <button type="button" aria-label={t("Arrêter la réponse")} onClick={onStop} className={button}>
            <Square size={12} fill="currentColor" strokeWidth={0} />
          </button>
        ) : onVoice && !canSend ? (
          <MicButton onText={onVoice} />
        ) : (
          <button type="button" aria-label={t("Envoyer")} aria-disabled={!canSend} onClick={send} className={cn(button, !canSend && "opacity-25")}>
            <ArrowUp size={18} strokeWidth={2.4} />
          </button>
        )}
      </div>
    </div>
  );
}
