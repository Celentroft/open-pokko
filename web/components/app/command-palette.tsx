"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CornerDownLeft, Search } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

const normalize = (s) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

// Palette de commandes (Ctrl/⌘ K) : pages, agents, actions.
export function CommandPalette({ commands, onClose }: { commands?: any; onClose?: (...args: any[]) => any }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const list = useRef(null);
  const id = useId();

  const found = useMemo(() => {
    const q = normalize(query.trim());
    return q ? commands.filter((c) => normalize(`${c.label} ${c.group}`).includes(q)) : commands;
  }, [commands, query]);

  useEffect(() => {
    list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function run(c) {
    onClose();
    c.run();
  }

  function onKeyDown(e) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (found.length ? (i + (e.key === "ArrowDown" ? 1 : found.length - 1)) % found.length : 0));
    } else if (e.key === "Enter" && found[active]) {
      e.preventDefault();
      run(found[active]);
    }
  }

  let lastGroup = null;
  return (
    <Modal label={t("Palette de commandes")} onClose={onClose} className="mb-auto mt-[12vh] h-fit max-w-lg max-sm:mt-0">
      <div className="flex items-center gap-3 border-b border-border px-4">
        <Search size={18} className="shrink-0 text-ink-3" />
        <input
          autoFocus
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          placeholder={t("Aller à une page, un Pok, une action…")}
          aria-label={t("Rechercher une commande")}
          role="combobox"
          aria-expanded
          aria-controls={id}
          aria-activedescendant={found[active] ? `${id}-${active}` : undefined}
          className="h-14 w-full bg-transparent text-body outline-none max-sm:text-[16px]"
        />
        <kbd className="kbd max-sm:hidden">{t("Échap")}</kbd>
      </div>
      <div ref={list} id={id} role="listbox" className="max-h-[min(420px,60dvh)] overflow-y-auto p-2">
        {found.map((c, i) => {
          const heading = c.group !== lastGroup ? c.group : null;
          lastGroup = c.group;
          const Icon = c.icon;
          return (
            <div key={`${c.group}-${c.label}`}>
              {heading && <div className="px-2 pb-1 pt-2 text-micro font-medium text-ink-3">{heading}</div>}
              <div
                id={`${id}-${i}`}
                data-index={i}
                role="option"
                aria-selected={i === active}
                onMouseMove={() => setActive(i)}
                onClick={() => run(c)}
                className={cn("flex h-10 cursor-pointer items-center gap-3 rounded-control px-2.5 text-ui", i === active && "bg-accent")}
              >
                {c.avatar ? <AgentAvatar agent={c.avatar} size={20} /> : Icon && <Icon size={16} className="text-muted-foreground" />}
                <span className="min-w-0 flex-1 truncate">{c.label}</span>
                {c.hint && <span className="text-micro text-ink-3">{c.hint}</span>}
                {i === active && <CornerDownLeft size={14} className="text-ink-3" />}
              </div>
            </div>
          );
        })}
        {!found.length && <p className="px-3 py-8 text-center text-ui text-muted-foreground">{t("Aucun résultat pour «")} {query} »</p>}
      </div>
    </Modal>
  );
}
