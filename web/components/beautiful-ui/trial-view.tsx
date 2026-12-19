import { FileCheck2, FilePen, FilePlus, FolderInput, Trash2, TriangleAlert, Undo2 } from "lucide-react";
import { integer } from "@/lib/format";
import { t } from "@/lib/i18n";
import { CAN_UNDO, CAN_UNDO_PART, CANNOT_UNDO, MANY, NOT_SURE, shortMove, undoWords, untouched, type Trial } from "@/lib/trial";
import { cn } from "@/lib/utils";

const count = (n: number, one: string, many: string) => (n === 1 ? t(one) : t(many, n >= MANY ? t("plus de 100 000") : integer(n)));
const UNDO = { [CAN_UNDO]: t(CAN_UNDO), [CAN_UNDO_PART]: t(CAN_UNDO_PART), [CANNOT_UNDO]: t(CANNOT_UNDO) };

function Line({ icon: Icon, tone, title, names = [], more = 0 }: { icon: any; tone?: string; title: string; names?: (string | [string, string])[]; more?: number }) {
  return (
    <li className="flex gap-3 px-4 py-2.5">
      <Icon size={15} aria-hidden className={cn("mt-[3px] shrink-0", tone ?? "text-ink-3")} />
      <div className="min-w-0 flex-1">
        <p className={cn("text-ui font-medium", tone)}>{title}</p>
        {names.map((name, i) => (
          <p key={i} className="text-caption text-ink-2 [overflow-wrap:anywhere]">
            {/* bdi : un nom écrit de droite à gauche ne dérange pas le reste de la ligne. */}
            {Array.isArray(name) ? <><bdi>{name[0]}</bdi> <span aria-hidden className="text-ink-3">→</span><span className="sr-only">{t("vers")}</span> <bdi>{name[1]}</bdi></> : <bdi>{name}</bdi>}
          </p>
        ))}
        {more > 0 && <p className="text-caption text-ink-3">{t("et {0} de plus", integer(more))}</p>}
      </div>
    </li>
  );
}

// Ce que l'action ferait, vu pendant un essai : l'utilisateur décide sur des conséquences, pas sur une commande.
export function TrialView({ trial }: { trial: Trial }) {
  const { deleted, moved, changed, created, outside, finished, tried } = trial;
  // Un dossier est un seul nom pour beaucoup de fichiers : « de plus » ne se dit que si chaque nom est un fichier.
  const rest = (p: { count: number; names: unknown[] }) => (p.names.length === 5 ? Math.max(0, p.count - 5) : 0);
  const undo = undoWords(trial);
  return (
    <ul aria-label={t("Ce qui va changer")} className="divide-y divide-border">
      {deleted.count > 0 && <Line icon={Trash2} tone="text-red" title={count(deleted.count, "Supprime 1 fichier", "Supprime {0} fichiers")} names={deleted.names} more={rest(deleted)} />}
      {moved.count > 0 && <Line icon={FolderInput} title={count(moved.count, "Déplace 1 élément", "Déplace {0} éléments")} names={moved.names.map(shortMove)} more={rest(moved)} />}
      {changed.count > 0 && <Line icon={FilePen} title={count(changed.count, "Modifie 1 fichier", "Modifie {0} fichiers")} names={changed.names} more={rest(changed)} />}
      {created.count > 0 && <Line icon={FilePlus} title={count(created.count, "Crée 1 fichier", "Crée {0} fichiers")} names={created.names} more={rest(created)} />}
      {untouched(trial) && finished && <Line icon={FileCheck2} title={tried ? t("L’essai n’a changé aucun fichier") : t("Ce fichier contient déjà exactement ça")} />}
      {!finished && <Line icon={TriangleAlert} tone="text-warning" title={t("L’essai n’a pas pu tout voir")} names={[t("Il lui faut peut-être Internet, un programme ouvert ou un fichier protégé. Pour de vrai, elle peut en faire plus que ce qui est écrit ici.")]} />}
      {outside.length > 0 && <Line icon={TriangleAlert} tone="text-warning" title={t("Touche aussi à un endroit que l’essai ne voit pas")} names={outside} />}
      <li className="flex flex-col gap-1 px-4 py-2.5 text-micro text-ink-3">
        {tried && <p>{t(NOT_SURE)}</p>}
        {undo && <p className={cn("flex gap-1.5", trial.undoable ? "text-ink-2" : "text-warning")}><Undo2 size={12} aria-hidden className="mt-[2px] shrink-0" /> {UNDO[undo]}</p>}
      </li>
    </ul>
  );
}
