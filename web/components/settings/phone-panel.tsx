"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Copy, Download, Share, Smartphone } from "lucide-react";
import { encode } from "uqr";
import { HookEditor, SHARE_IDEA } from "@/components/app/hooks";
import { Tailscale } from "@/components/app/servers";
import { SettingRow, SettingsGroup } from "@/components/settings/rows";
import { Button } from "@/components/ui/button";
import { copyText, useConfirm, useToast } from "@/components/ui/feedback";
import { Segmented } from "@/components/ui/segmented";
import { api } from "@/lib/client";
import { device, install, installed, useInstallOffer } from "@/lib/install";
import { t } from "@/lib/i18n";

const DOC = "https://github.com/open-pokko/open-pokko/blob/main/docs/phone.md";

// Toujours noir sur blanc, même en thème sombre : certains appareils photo ne lisent pas l'inverse.
function QrCode({ text }: { text: string }) {
  const { size, path } = useMemo(() => {
    const { data, size } = encode(text, { border: 2 });
    return { size, path: data.flatMap((row, y) => row.flatMap((on, x) => (on ? [`M${x} ${y}h1v1h-1z`] : []))).join("") };
  }, [text]);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={t("Code à scanner pour ouvrir {0}", text)} className="size-44 shrink-0 rounded-[14px] bg-white" shapeRendering="crispEdges">
      <path d={path} fill="#000" />
    </svg>
  );
}

const Steps = ({ children }: { children: React.ReactNode }) => <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-ui text-muted-foreground marker:text-ink-3">{children}</ol>;

// Mettre Open-Pokko sur son téléphone : une adresse en https, un code à scanner, puis partager vers un Pok.
export function PhonePanel({ data }: { data: any }) {
  const [phone, setPhone] = useState<{ address: string; secure: string; tailscale: any } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [here] = useState(device);
  const [kind, setKind] = useState(here === "android" ? "android" : "iphone");
  const offer = useInstallOffer();
  const toast = useToast();
  const confirm = useConfirm();

  const load = useCallback(() => api("phone").then((next) => (setPhone(next), setError("")), (e) => setError(e.message)), []);
  useEffect(() => {
    load();
  }, [load]);

  if (error) return <p role="alert" className="text-ui text-destructive">{error}</p>;
  if (!phone) return null;
  // Déjà ouvert en https : cette adresse marche, pas besoin d'en chercher une autre.
  const address = location.protocol === "https:" && location.hostname !== "localhost" ? location.origin : phone.address;
  const tailscale = phone.tailscale;

  async function act(method: string, done: string) {
    setBusy(true);
    try {
      await api("phone", method);
      await load();
      toast(done);
    } catch (e) {
      toast(t("Action impossible"), { tone: "error", detail: e.message });
    }
    setBusy(false);
  }

  async function close() {
    if (await confirm({ title: t("Couper l’adresse sécurisée ?"), body: t("Les téléphones qui s’en servent ne pourront plus ouvrir Open-Pokko."), action: t("Couper l’accès"), danger: true })) act("DELETE", t("Adresse coupée"));
  }

  return (
    <>
      {!address ? (
        <SettingsGroup title={t("D’abord, une adresse sécurisée")} hint={t("Un téléphone n’installe Open-Pokko et ne reçoit ses notifications que par une adresse en https.")}>
          {!tailscale ? (
            <SettingRow title={t("Demande à ton administrateur")} description={t("Il peut l’activer ici même, dans ses réglages.")} />
          ) : !tailscale.managed ? (
            <SettingRow title={t("Choisis comment l’obtenir")} description={t("Avec Tailscale ou ton propre nom de domaine : le guide explique les deux.")}>
              <Button size="sm" asChild><a href={DOC} target="_blank" rel="noreferrer">{t("Ouvrir le guide")}</a></Button>
            </SettingRow>
          ) : tailscale.state !== "on" ? (
            <div className="p-4"><Tailscale status={tailscale} onStatus={(next) => setPhone((p) => p && { ...p, tailscale: next })} /></div>
          ) : (
            <SettingRow title={t("Activer l’adresse sécurisée")} description={t("Seuls tes appareils Tailscale pourront l’ouvrir. Le nom de cette adresse, lui, figure dans le registre public des certificats. La première fois, compte une minute.")}>
              <Button variant="primary" size="sm" busy={busy} onClick={() => act("POST", t("Adresse sécurisée prête"))}>{t("Activer")}</Button>
            </SettingRow>
          )}
        </SettingsGroup>
      ) : (
        <SettingsGroup title={t("Installer Open-Pokko")}>
          <div className="flex gap-6 p-5 max-sm:flex-col">
            {here === "computer" && <QrCode text={address} />}
            <div className="flex min-w-0 flex-1 flex-col gap-4">
              {here === "computer" && <Segmented size="sm" label={t("Ton téléphone")} options={[{ id: "iphone", label: t("iPhone, iPad") }, { id: "android", label: t("Android") }]} value={kind} onChange={setKind} className="self-start" />}
              {installed() ? (
                <p className="text-ui text-muted-foreground">{t("C’est fait : tu utilises l’app installée.")}</p>
              ) : offer && here === "android" ? (
                <Button variant="primary" className="self-start" onClick={install}><Download size={15} /> {t("Installer l’app")}</Button>
              ) : (
                <Steps>
                  {address.endsWith(".ts.net") && here === "computer" && <li>{t("Installe l’app Tailscale sur ton téléphone et connecte-toi avec le même compte.")}</li>}
                  {here === "computer" && <li>{kind === "iphone" ? t("Scanne le code avec l’appareil photo : la page s’ouvre dans Safari.") : t("Scanne le code avec l’appareil photo : la page s’ouvre dans Chrome.")}</li>}
                  <li>{kind === "iphone" ? t("Touche Partager, puis « Sur l’écran d’accueil ».") : t("Ouvre le menu ⋮, puis « Installer l’application ».")}</li>
                  <li>{t("Ouvre Open-Pokko depuis son icône, connecte-toi, puis active les notifications dans Réglages → Notifications.")}</li>
                </Steps>
              )}
              <div className="flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-control bg-muted px-3 py-2 font-mono text-caption">{address}</code>
                <Button size="sm" icon aria-label={t("Copier l’adresse")} onClick={async () => (await copyText(address)) ? toast(t("Adresse copiée")) : toast(t("Copie impossible"), { tone: "error" })}><Copy size={14} /></Button>
              </div>
            </div>
          </div>
          {phone.secure && tailscale && (
            <SettingRow title={t("Adresse sécurisée active")} description={t("Par Tailscale : seuls tes appareils peuvent l’ouvrir.")}>
              <Button size="sm" busy={busy} onClick={close}>{t("Couper l’accès")}</Button>
            </SettingRow>
          )}
        </SettingsGroup>
      )}

      {address && (
        <SettingsGroup title={t("Partager vers un Pok")} hint={t("Un lien, une photo, un PDF : envoie-les à un Pok depuis n’importe quelle app.")}>
          {kind === "android" ? (
            <SettingRow title={<span className="flex items-center gap-2"><Smartphone size={15} /> {t("Rien à régler")}</span>} description={t("Une fois l’app installée : Partager → Open-Pokko, puis choisis ton Pok.")} />
          ) : (
            <IphoneShare agents={data.agents} origin={address} />
          )}
        </SettingsGroup>
      )}
    </>
  );
}

// Un iPhone ne laisse pas une app web recevoir un partage : on passe par l'app Raccourcis et une adresse secrète.
function IphoneShare({ agents, origin }: { agents: any[]; origin: string }) {
  const [hooks, setHooks] = useState<any[]>([]);
  const [open, setOpen] = useState<{ hook: any } | null>(null);
  const load = useCallback(async () => {
    const next = (await api("hooks")).hooks;
    setHooks(next);
    return next;
  }, []);
  useEffect(() => {
    load().catch(() => {});
  }, [load]);
  const mine = hooks.find((h) => h.name === SHARE_IDEA.name);
  return (
    <>
      <SettingRow title={<span className="flex items-center gap-2"><Share size={15} /> {t("Avec un raccourci iPhone")}</span>} description={t("Il s’ajoute au menu Partager. Ton Pok regarde ce que tu envoies et te répond par une notification.")}>
        <Button size="sm" onClick={() => setOpen({ hook: mine ?? null })}>{mine ? t("Voir mon raccourci") : t("Préparer mon raccourci")}</Button>
      </SettingRow>
      {open && (
        <HookEditor
          key={open.hook?.id ?? "new"}
          hook={open.hook}
          idea={SHARE_IDEA}
          agents={agents}
          origin={origin}
          start="share"
          onClose={() => setOpen(null)}
          onChange={async (id) => {
            const next = await load();
            setOpen(id ? { hook: next.find((h) => h.id === id) } : null);
          }}
        />
      )}
    </>
  );
}
