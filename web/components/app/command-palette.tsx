"use client";

import { useEffect, useState } from "react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut } from "@/components/ui/command";
import { Modal } from "@/components/ui/modal";
import { api } from "@/lib/client";
import { shortDate } from "@/lib/format";
import { t } from "@/lib/i18n";

const normalize = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

type Entry = { group: string; label: string; hint?: string; icon?: any; avatar?: any; run: () => void };
type Hit = { id: number; agentId: string; time: number; mine: boolean; text: string };
// Les messages trouvés sont déjà filtrés par le serveur : ils restent, après les commandes.
const MESSAGE = "message-";

// Palette de commandes (Ctrl/⌘ K) : Poks, pages, actions, et ce qui s'est dit dans les conversations.
export function CommandPalette({ commands, agents, onMessage, onClose }: { commands: Entry[]; agents: any[]; onMessage: (hit: Hit) => void; onClose: () => void }) {
  const groups = [...new Set(commands.map((c) => c.group))];
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const q = query.trim();

  useEffect(() => {
    let here = true;
    const timer = setTimeout(() => {
      if (q.length < 2) return setHits([]);
      api(`search?q=${encodeURIComponent(q)}`).then((found) => here && setHits(found), () => {});
    }, 180);
    return () => {
      here = false;
      clearTimeout(timer);
    };
  }, [q]);

  // Un Pok parti n'a plus de conversation à ouvrir.
  const shown = hits.map((hit) => ({ ...hit, agent: agents.find((a) => a.id === hit.agentId) })).filter((hit) => hit.agent);

  return (
    <Modal label={t("Palette de commandes")} onClose={onClose} className="mt-[12vh] mb-auto max-w-[540px] max-sm:mt-0">
      <Command loop filter={(value, search) => (value.startsWith(MESSAGE) ? 0.01 : normalize(value).includes(normalize(search.trim())) ? 1 : 0)} label={t("Palette de commandes")}>
        <CommandInput autoFocus className="h-13" value={query} onValueChange={setQuery} placeholder={t("Un Pok, une page, un mot d’une conversation…")} aria-label={t("Rechercher une commande")} />
        <CommandList className="max-h-[min(420px,60dvh)]">
          <CommandEmpty>{t("Aucun résultat")}</CommandEmpty>
          {groups.map((group) => (
            <CommandGroup key={group} heading={group}>
              {commands.filter((c) => c.group === group).map((c, i) => (
                <CommandItem
                  key={`${c.label}-${i}`}
                  // Deux Poks peuvent porter le même nom : le rang les distingue.
                  value={`${c.label} ${group} ${i}`}
                  onSelect={() => {
                    onClose();
                    c.run();
                  }}
                >
                  {c.avatar ? <AgentAvatar agent={c.avatar} size={20} /> : c.icon && <c.icon size={16} />}
                  <span className="min-w-0 flex-1 truncate">{c.label}</span>
                  {c.hint && <CommandShortcut>{c.hint}</CommandShortcut>}
                </CommandItem>
              ))}
            </CommandGroup>
          ))}
          {shown.length > 0 && (
            <CommandGroup heading={t("Dans les conversations")}>
              {shown.map((hit) => (
                <CommandItem
                  key={hit.id}
                  value={`${MESSAGE}${hit.id}`}
                  onSelect={() => {
                    onClose();
                    onMessage(hit);
                  }}
                >
                  <AgentAvatar agent={hit.agent} size={20} />
                  <span className="min-w-0 flex-1 truncate">{hit.mine && <span className="text-muted-foreground">{t("Toi :")} </span>}{hit.text}</span>
                  <CommandShortcut>{shortDate(hit.time)}</CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
        </CommandList>
      </Command>
    </Modal>
  );
}
