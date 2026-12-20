"use client";

import { useState } from "react";
import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { copyText, useToast } from "@/components/ui/feedback";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { Segmented } from "@/components/ui/segmented";
import { t } from "@/lib/i18n";

export function Copyable({ text, label }: { text: string; label: string }) {
  const toast = useToast();
  return (
    <div className="mt-2 flex items-start gap-2 rounded-control bg-muted py-1 pl-3 pr-1">
      <code className="min-w-0 flex-1 whitespace-pre-wrap py-1.5 font-mono text-caption [overflow-wrap:anywhere]">{text}</code>
      <Button variant="ghost" size="sm" icon aria-label={label} onClick={async () => (await copyText(text)) && toast(t("Copié"))}><Copy size={15} /></Button>
    </div>
  );
}

export function Steps({ steps }: { steps: React.ReactNode[] }) {
  return (
    <ol className="flex flex-col gap-5">
      {steps.map((step, i) => (
        <li key={i} className="flex gap-3">
          <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-muted text-caption font-semibold tabular-nums">{i + 1}</span>
          <div className="min-w-0 flex-1 pt-0.5 text-ui">{step}</div>
        </li>
      ))}
    </ol>
  );
}

const LINK = "font-medium underline underline-offset-2";

// Comment relier un ordinateur : son PC avec Pokko Nest, ou un bureau sur un serveur avec Pokko Burrow.
export function ConnectComputer({ onClose }: { onClose: () => void }) {
  const [kind, setKind] = useState("nest");
  const origin = window.location.origin;
  return (
    <Modal label={t("Relier un ordinateur")} onClose={onClose} className="sm:max-w-lg">
      <ModalHeader title={t("Relier un ordinateur")} onClose={onClose} />
      <div className="flex flex-col gap-5 overflow-y-auto px-6 pb-6 pt-1 max-sm:px-4">
        <Segmented label={t("Quel ordinateur ?")} value={kind} onChange={setKind} className="self-start" options={[{ id: "nest", label: t("Mon ordinateur") }, { id: "burrow", label: t("Un terrier sur un serveur") }]} />
        {kind === "nest" ? (
          <Steps
            steps={[
              <>{t("Installe Pokko Nest :")} <a className={LINK} href="https://github.com/open-pokko/nest#readme" target="_blank" rel="noreferrer">github.com/open-pokko/nest</a></>,
              <>{t("Ouvre-le et colle l’adresse de ton Open-Pokko :")}<Copyable text={origin} label={t("Copier l’adresse")} /></>,
              t("Connecte-toi avec ton e-mail et ton mot de passe, puis choisis ce que tes Poks ont le droit de faire. L’ordinateur apparaît ici."),
            ]}
          />
        ) : (
          <Steps
            steps={[
              <>{t("Sur le serveur (il faut Docker), récupère Pokko Burrow :")}<Copyable text={"git clone https://github.com/open-pokko/burrow.git\ncd burrow"} label={t("Copier la commande")} /></>,
              <>{t("Creuse un terrier et relie-le :")}<Copyable text={`./burrow new pip ${origin}`} label={t("Copier la commande")} /></>,
              t("Le terrier apparaît ici : tu peux ouvrir son bureau et regarder tes Poks travailler."),
            ]}
          />
        )}
      </div>
    </Modal>
  );
}
