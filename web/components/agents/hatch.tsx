"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { ImportPok } from "@/components/agents/pok-file";
import { useToast } from "@/components/ui/feedback";
import { DEFAULT_CONFIG, soulPrompt } from "@/lib/agents";
import { api } from "@/lib/client";
import { t } from "@/lib/i18n";

// Les quatre œufs. `names` : le premier nom encore libre est proposé.
const ROLES = [
  { type: "researcher", label: t("Un chercheur"), hint: t("Il fouille le web et te fait le point."), color: "#8AA4FF", names: ["Mochi", "Sora", "Nori"] },
  { type: "organizer", label: t("Un organisateur"), hint: t("Il retient tout et te le rappelle."), color: "#5FD6A0", names: ["Kumo", "Mugi", "Fuji"] },
  { type: "skeptic", label: t("Un contradicteur"), hint: t("Il cherche la faille dans tes idées."), color: "#FFC05C", names: ["Tora", "Kiri", "Yuzu"] },
  { type: "companion", label: t("Un copain"), hint: t("Il est là pour discuter, c’est tout."), color: "#FF7A59", names: ["Hana", "Momo", "Riku"] },
];

const BIG = "flex h-14 items-center rounded-full bg-brand px-10 text-[19px] font-semibold text-brand-foreground shadow-[0_5px_0_color-mix(in_oklab,var(--brand),black_32%)] transition-transform active:translate-y-0.5 disabled:opacity-60";

function freeName(role, taken: string[]) {
  const used = new Set(taken.map((n) => n.toLowerCase()));
  return role.names.find((n) => !used.has(n.toLowerCase())) ?? `${role.names[0]} ${taken.length + 1}`;
}

// Création d'un Pok : un seul choix, l'œuf éclot, on lui donne un nom.
export function Hatch({ agents, onClose, onCreated }: { agents: any[]; onClose: () => void; onCreated: (id: string) => Promise<void> }) {
  const [role, setRole] = useState(ROLES[0]);
  const [born, setBorn] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  useEffect(() => {
    const key = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);

  async function create(e) {
    e.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      const config = { ...DEFAULT_CONFIG, name: name.trim(), type: role.type, color: role.color, shape: "pebble", mouth: "smile", prompt: soulPrompt(role.type) };
      const { id } = await api("agents", "POST", { config });
      await onCreated(id);
    } catch (error) {
      toast(t("Il n’a pas pu naître"), { tone: "error", detail: error.message });
      setBusy(false);
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={t("Nouveau Pok")} className="dots fixed inset-0 z-40 flex flex-col items-center overflow-y-auto bg-background p-6">
      <div className="flex shrink-0 justify-end self-stretch">
        <button onClick={onClose} aria-label={t("Fermer")} className="grid size-[46px] place-items-center rounded-full border-2 border-border bg-surface hover:border-border-strong">
          <X size={20} strokeWidth={2.5} />
        </button>
      </div>

      {!born ? (
        <div className="flex w-full max-w-[940px] flex-col items-center gap-7 pt-4 sm:pt-10">
          <div className="text-center">
            <h1 className="text-[32px] font-bold leading-tight sm:text-[40px]">{t("Tu as besoin de quoi ?")}</h1>
            <p className="mt-2 text-[18px] text-muted-foreground">{t("Un seul choix. Le reste, c’est la surprise de l’œuf.")}</p>
          </div>
          <div className="grid w-full grid-cols-2 gap-[18px] md:grid-cols-4" role="radiogroup" aria-label={t("Rôle")}>
            {ROLES.map((r) => (
              <button
                key={r.type}
                role="radio"
                aria-checked={r === role}
                onClick={() => setRole(r)}
                className="flex flex-col items-center gap-2.5 rounded-[30px] border-[3px] bg-surface px-[18px] py-[22px] text-center shadow-[0_7px_0_var(--edge)] transition-transform hover:-translate-y-1"
                style={{ borderColor: r === role ? "var(--brand)" : "var(--border)" }}
              >
                <svg width="76" height="92" viewBox="0 0 80 100" aria-hidden>
                  <path d="M40 4c20 0 34 32 34 54 0 23-15 38-34 38S6 81 6 58C6 36 20 4 40 4Z" fill={r.color} />
                  <g fill="#F8ECE2"><circle cx="27" cy="40" r="6" /><circle cx="55" cy="62" r="8" /><circle cx="31" cy="74" r="4" /></g>
                </svg>
                <span className="text-[21px] font-semibold leading-7">{r.label}</span>
                <span className="text-body leading-snug text-muted-foreground">{r.hint}</span>
              </button>
            ))}
          </div>
          <button
            onClick={() => {
              setName(freeName(role, agents.map((a) => a.name)));
              setBorn(true);
            }}
            className={BIG}
          >
            {t("Faire éclore")}
          </button>
          <ImportPok onImported={onCreated} />
        </div>
      ) : (
        <form onSubmit={create} className="flex flex-col items-center gap-[18px] pt-4 text-center sm:pt-10">
          <svg width="230" height="230" viewBox="0 0 100 100" aria-hidden style={{ animation: "hop 600ms var(--ease-out) both" }}>
            <path d="M50 14c26 0 42 18 42 42 0 23-16 34-42 34S8 79 8 56c0-24 16-42 42-42Z" fill={role.color} />
            <path d="M50 15c0-8 5-12 12-12-1 8-5 12-12 12Z" fill={role.color} />
            <path d="M28 51q7-8 14 0M58 51q7-8 14 0" fill="none" stroke="#2B1D16" strokeWidth="5" strokeLinecap="round" />
            <path d="M42 66q8 8 16 0" fill="none" stroke="#2B1D16" strokeWidth="4.5" strokeLinecap="round" />
          </svg>
          <h1 className="text-[40px] font-bold leading-tight">{t("Il est né !")}</h1>
          <label htmlFor="pok-name" className="text-[17px] text-muted-foreground">{t("Tu l’appelles comment ?")}</label>
          <input id="pok-name" autoFocus value={name} maxLength={32} onChange={(e) => setName(e.target.value)} className="h-14 w-[280px] rounded-full border-[3px] border-border bg-muted text-center text-[22px] font-semibold outline-none focus:border-brand" />
          <button type="submit" disabled={busy || !name.trim()} className={`${BIG} mt-2`}>{t("Dire bonjour")}</button>
          <button type="button" onClick={() => setBorn(false)} className="h-11 text-[16px] text-muted-foreground hover:text-foreground">{t("Changer de rôle")}</button>
          <p className="text-body text-ink-3">{t("Son look se change plus tard, quand tu veux.")}</p>
        </form>
      )}
    </div>
  );
}
