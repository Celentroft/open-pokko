"use client";

import { AgentAvatar } from "@/components/agents/agent-avatar";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut } from "@/components/ui/command";
import { Modal } from "@/components/ui/modal";
import { t } from "@/lib/i18n";

const normalize = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

type Entry = { group: string; label: string; hint?: string; icon?: any; avatar?: any; run: () => void };

// Palette de commandes (Ctrl/⌘ K) : Poks, pages, actions.
export function CommandPalette({ commands, onClose }: { commands: Entry[]; onClose: () => void }) {
  const groups = [...new Set(commands.map((c) => c.group))];
  return (
    <Modal label={t("Palette de commandes")} onClose={onClose} className="mt-[12vh] mb-auto max-w-[540px] max-sm:mt-0">
      <Command loop filter={(value, search) => (normalize(value).includes(normalize(search.trim())) ? 1 : 0)} label={t("Palette de commandes")}>
        <CommandInput autoFocus className="h-13" placeholder={t("Aller à une page, un Pok, une action…")} aria-label={t("Rechercher une commande")} />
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
        </CommandList>
      </Command>
    </Modal>
  );
}
