"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// Retours à l'utilisateur : toasts (bas droite, 4 s) et confirmations en dialogue.
export type ToastOptions = { tone?: "success" | "error" | "info"; detail?: React.ReactNode; duration?: number };
export type ConfirmOptions = { title: string; body?: React.ReactNode; action?: string; cancel?: string; danger?: boolean };
type Feedback = { toast: (text: string, options?: ToastOptions) => void; confirm: (options: ConfirmOptions) => Promise<boolean> };

const Context = createContext<Feedback>({ toast: () => {}, confirm: async () => false });

const TONES = {
  success: { icon: CircleCheck, className: "text-success" },
  error: { icon: CircleAlert, className: "text-destructive" },
  info: { icon: Info, className: "text-muted-foreground" },
};

export function FeedbackProvider({ children }: { children?: React.ReactNode }) {
  const [toasts, setToasts] = useState([]);
  const [ask, setAsk] = useState(null);
  const next = useRef(0);

  const dismiss = useCallback((id) => setToasts((all) => all.filter((t) => t.id !== id)), []);

  const toast = useCallback(
    (text: string, { tone = "success", detail, duration = 4000 }: ToastOptions = {}) => {
      const id = ++next.current;
      setToasts((all) => [...all.filter((t) => t.text !== text), { id, text, tone, detail }].slice(-3));
      setTimeout(() => dismiss(id), duration);
    },
    [dismiss],
  );

  // confirm({ title, body, action, danger }) → Promise<boolean>
  const confirm = useCallback((options: ConfirmOptions) => new Promise<boolean>((resolve) => setAsk({ ...options, resolve })), []);

  const value = useMemo(() => ({ toast, confirm }), [toast, confirm]);

  function answer(result) {
    ask?.resolve(result);
    setAsk(null);
  }

  return (
    <Context value={value}>
      {children}
      <div
        role="status"
        aria-live="polite"
        data-toasts
        className="pointer-events-none fixed inset-x-3 bottom-[calc(76px+var(--safe-bottom))] z-[100] flex flex-col items-center gap-2 md:inset-x-auto md:bottom-5 md:right-5 md:items-end"
      >
        {toasts.map((item) => {
          const { icon: Icon, className } = TONES[item.tone] ?? TONES.info;
          return (
            <div
              key={item.id}
              className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-card bg-surface py-3 pl-3.5 pr-2 shadow-raised"
              style={{ animation: "slide-up 220ms var(--ease-out) both" }}
            >
              <Icon size={18} className={cn("mt-px shrink-0", className)} />
              <div className="min-w-0 flex-1">
                <p className="text-ui font-medium">{item.text}</p>
                {item.detail && <p className="mt-0.5 text-caption text-muted-foreground">{item.detail}</p>}
              </div>
              <button type="button" onClick={() => dismiss(item.id)} aria-label={t("Fermer")} className="grid size-6 shrink-0 place-items-center rounded-chip text-ink-3 hover:bg-accent hover:text-foreground">
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>
      {ask && (
        <Modal label={ask.title} onClose={() => answer(false)} className="h-fit max-w-sm max-sm:m-auto max-sm:h-fit max-sm:max-h-[92dvh] max-sm:w-[92vw] max-sm:rounded-panel max-sm:border">
          <div className="p-6">
            <h2 className="text-title font-semibold">{ask.title}</h2>
            {ask.body && <div className="mt-2 text-ui text-muted-foreground">{ask.body}</div>}
            <div className="mt-6 flex justify-end gap-2">
              <Button autoFocus onClick={() => answer(false)}>{ask.cancel ?? t("Annuler")}</Button>
              <Button variant={ask.danger ? "danger-solid" : "primary"} onClick={() => answer(true)}>{ask.action ?? t("Confirmer")}</Button>
            </div>
          </div>
        </Modal>
      )}
    </Context>
  );
}

export const useToast = () => useContext(Context).toast;
export const useConfirm = () => useContext(Context).confirm;

// Copie dans le presse-papiers, avec repli quand `navigator.clipboard` n'existe pas (HTTP sur un autre hôte).
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = Object.assign(document.createElement("textarea"), { value: text });
    area.style.cssText = "position:fixed;opacity:0";
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}
