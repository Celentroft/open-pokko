"use client";

import { useState } from "react";
import { CalendarDays, Check, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/feedback";
import { SectionTitle } from "@/components/ui/page";
import { api } from "@/lib/client";
import { language, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export const todayISO = () => new Date().toLocaleDateString("sv"); // AAAA-MM-JJ, à l'heure d'ici
export const dueLabel = (due: string) => (due === todayISO() ? t("Aujourd’hui") : new Date(`${due}T12:00`).toLocaleDateString(language(), { day: "numeric", month: "long" }));

export function Tick({ done, label, onClick }: { done: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" role="checkbox" aria-checked={done} aria-label={label} onClick={onClick} className={cn("relative grid size-5 shrink-0 place-items-center rounded-full border transition-colors after:absolute after:-inset-2.5", done ? "border-brand bg-brand text-brand-foreground" : "border-border-strong hover:bg-accent")}>
      {done && <Check size={12} strokeWidth={3} style={{ animation: "pop-in 180ms var(--ease-out)" }} />}
    </button>
  );
}

// Les choses à faire : toi et tous tes Poks écrivez sur la même liste.
export function Todos({ todos, onChange }: { todos: any[]; onChange: () => Promise<void> }) {
  const [text, setText] = useState("");
  const [due, setDue] = useState("");
  // Coché tout de suite à l'écran, le serveur suit.
  const [local, setLocal] = useState<Record<number, boolean>>({});
  const toast = useToast();

  async function act(work: () => Promise<any>) {
    try {
      await work();
    } catch (e) {
      toast(t("Impossible"), { tone: "error", detail: e.message });
    }
    await onChange();
    setLocal({});
  }

  function add(e) {
    e.preventDefault();
    const said = text.trim();
    if (!said) return;
    setText("");
    setDue("");
    act(() => api("todos", "POST", { text: said, due }));
  }

  return (
    <section>
      <SectionTitle>{t("À faire")}</SectionTitle>
      <div className="divide-y divide-border rounded-card border border-border">
        {todos.map((todo) => {
          const done = local[todo.id] ?? !!todo.doneAt;
          const late = !done && todo.due && todo.due < todayISO();
          return (
            <div key={todo.id} className="group flex items-center gap-3 py-2 pl-4 pr-2">
              <Tick
                done={done}
                label={todo.text}
                onClick={() => {
                  setLocal((l) => ({ ...l, [todo.id]: !done }));
                  act(() => api(`todos/${todo.id}`, "PATCH", { done: !done }));
                }}
              />
              <span className={cn("min-w-0 flex-1 text-ui [overflow-wrap:anywhere]", done && "text-ink-3 line-through")}>{todo.text}</span>
              {todo.due && <span className={cn("shrink-0 text-caption tabular-nums", late ? "text-destructive" : "text-ink-3")}>{late ? t("En retard · {0}", dueLabel(todo.due)) : dueLabel(todo.due)}</span>}
              <Button variant="ghost" icon aria-label={t("Retirer {0}", todo.text)} onClick={() => act(() => api(`todos/${todo.id}`, "DELETE"))} className="size-8 text-ink-3 focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0"><X size={15} /></Button>
            </div>
          );
        })}
        <form onSubmit={add} className="flex items-center gap-3 py-1.5 pl-4 pr-2">
          <Plus size={18} className="shrink-0 text-ink-3" aria-hidden />
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} aria-label={t("Ajouter une chose à faire")} placeholder={t("Ajouter une chose à faire")} className="h-8 min-w-0 flex-1 bg-transparent text-ui outline-none placeholder:text-ink-3" />
          {text.trim() && (
            // Le sélecteur de date du système, sous un bouton aux couleurs de l'app.
            <span className={cn("relative flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-caption text-ink-3 hover:bg-accent hover:text-foreground has-focus-visible:outline-2 has-focus-visible:outline-ring", due && "bg-muted text-foreground")}>
              <CalendarDays size={15} aria-hidden />
              {due ? dueLabel(due) : <span className="max-sm:sr-only">{t("Date")}</span>}
              <input type="date" value={due} min={todayISO()} onChange={(e) => setDue(e.target.value)} onClick={(e) => e.currentTarget.showPicker?.()} aria-label={t("Pour quand ?")} className="absolute inset-0 cursor-pointer opacity-0" />
            </span>
          )}
          {text.trim() && <Button size="sm" type="submit">{t("Ajouter")}</Button>}
        </form>
      </div>
    </section>
  );
}
