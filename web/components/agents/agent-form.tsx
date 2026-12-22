"use client";

import { useState } from "react";
import { Check, ChevronDown, Dices, ExternalLink, Pipette, Shuffle, Swords } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { SoulIcon } from "@/components/agents/soul-icon";
import { useVoiceStatus } from "@/components/agents/voice";
import { ModelIcon, SERVICE_COLORS, ServiceIcon } from "@/components/brand/services";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Field, SecretInput } from "@/components/ui/field";
import { Switch, SwitchRow } from "@/components/ui/switch";
import { Tip } from "@/components/ui/tip";
import { AGENT_TYPES, BANNERS, BANNER_NAMES, COLORS, COLOR_NAMES, EYES, EYES_NAMES, MOUTHS, MOUTH_NAMES, PATTERN_NAMES, SHAPES, SHAPE_NAMES, TYPE_GROUPS, isStockPrompt, randomLook, soulPrompt } from "@/lib/agents";
import { bannerMarkup } from "@/lib/avatar";
import { api } from "@/lib/client";
import { randomName } from "@/lib/names";
import { readableOn } from "@/lib/theme";
import { ColorPicker } from "@/components/ui/color-picker";
import { cn } from "@/lib/utils";
import { LANGUAGES, fromServer, t } from "@/lib/i18n";

// Banque d'âmes, rangée par groupe.
function Mission({ value, onChange }: { value?: any; onChange?: (...args: any[]) => any }) {
  return (
    <fieldset>
      <legend className="mb-1 text-ui font-medium">{t("Âme")}</legend>
      <p className="mb-3 text-caption text-muted-foreground">{t("Le rôle du Pok. Ses instructions, plus bas, restent sa personnalité.")}</p>
      <div role="radiogroup" aria-label={t("Âme du Pok")} className="flex flex-col gap-4">
        {TYPE_GROUPS.map((group) => (
          <div key={group}>
            <div className="mb-1.5 text-micro font-medium uppercase tracking-wide text-ink-3">{group}</div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {Object.entries(AGENT_TYPES)
                .filter(([, t]) => t.group === group)
                .map(([id, t]) => {
                  const on = value === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => onChange(id)}
                      className={cn(
                        "flex items-start gap-3 rounded-card border border-border-strong p-3 text-left transition-colors duration-120 hover:bg-accent/50",
                        on && "border-brand bg-accent-tint hover:bg-accent-tint",
                      )}
                    >
                      <span className={cn("grid size-8 shrink-0 place-items-center rounded-control bg-field", on ? "text-brand-text" : "text-muted-foreground")}>
                        <SoulIcon type={id} size={16} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2 text-ui font-medium">
                          {t.label}
                          {on && <Check size={14} className="ml-auto shrink-0 text-brand-text" />}
                        </span>
                        <span className="mt-0.5 block text-caption text-muted-foreground">{t.hint}</span>
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>
        ))}
      </div>
    </fieldset>
  );
}

// Une rangée d'options d'apparence, chacune prévisualisée sur l'avatar du Pok.
// Le personnage n'a que deux rendus : mat (uni) ou brillant (reflet doux).
const LOOK_PATTERNS = ["plain", "glow"];

function LookOptions({ label, field, options, names, config, set, preview = (v) => ({ [field]: v }) }: { label?: any; field?: any; options?: any; names?: any; config?: any; set?: any; preview?: any }) {
  return (
    <fieldset>
      <legend className="mb-1.5 flex items-baseline gap-2 text-ui font-medium">
        {label}
        <span className="text-caption font-normal text-muted-foreground">{names[config[field]] ?? names[options[0]]}</span>
      </legend>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
        {options.map((value) => {
          const on = (config[field] ?? options[0]) === value;
          return (
            <Tip key={value} label={names[value]}>
              <button
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={names[value]}
                onClick={() => set({ [field]: value })}
                className={cn(
                  "grid size-11 place-items-center rounded-control border border-border-strong transition-colors duration-120 hover:bg-accent/50",
                  on && "border-brand bg-accent-tint hover:bg-accent-tint",
                )}
              >
                <AgentAvatar agent={{ ...config, ...preview(value), offline: null, paused: false }} size={28} />
              </button>
            </Tip>
          );
        })}
      </div>
    </fieldset>
  );
}

// Bannière (profil Discord) : grand aperçu du choix, puis les six designs en miniature.
function BannerPicker({ config, set }: { config?: any; set?: any }) {
  const ink = readableOn(config.color);
  const current = config.banner ?? BANNERS[0];
  const art = (banner, uid) => ({ dangerouslySetInnerHTML: { __html: bannerMarkup({ ...config, banner }, ink, { width: 500, uid }) } });
  return (
    <fieldset>
      <legend className="mb-1.5 flex items-baseline gap-2 text-ui font-medium">
        {t("Bannière")}
        <span className="text-caption font-normal text-muted-foreground">{BANNER_NAMES[current]} {t("· profil du bot Discord")}</span>
      </legend>
      <div aria-hidden className="mb-2 aspect-[5/2] w-full overflow-hidden rounded-card shadow-hairline [&>svg]:size-full" {...art(current, "bnow")} />
      <div role="radiogroup" aria-label={t("Bannière")} className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {BANNERS.map((banner) => {
          const on = current === banner;
          return (
            <button
              key={banner}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => set({ banner })}
              className={cn("flex flex-col gap-1 rounded-control p-1 text-left text-caption text-muted-foreground transition-colors hover:bg-accent/50", on && "bg-accent-tint text-foreground ring-1 ring-brand")}
            >
              <span aria-hidden className="aspect-[5/2] w-full overflow-hidden rounded-chip [&>svg]:size-full" {...art(banner, `b${banner}`)} />
              <span className="px-0.5">{BANNER_NAMES[banner]}</span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

// taken : noms des autres Poks, que le tirage au sort évite.
export function IdentityFields({ config, onChange, error, nameRef, taken = [] }: { config?: any; onChange?: (...args: any[]) => any; error?: any; nameRef?: any; taken?: any }) {
  const set = (patch) => onChange({ ...config, ...patch });
  const custom = !COLORS.includes(config.color);
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start gap-4">
        <div className="flex shrink-0 flex-col items-center gap-2">
          <AgentAvatar agent={{ ...config, offline: null, paused: false }} size={72} />
          <Button size="sm" variant="ghost" onClick={() => set(randomLook())}>
            <Shuffle size={13} /> {t("Au hasard")}
          </Button>
        </div>
        <Field label={t("Nom")} error={error} className="flex-1">
          {(p) => (
            <div className="relative">
              <input {...p} ref={nameRef} data-autofocus className="field pr-11" value={config.name} maxLength={32} onChange={(e) => set({ name: e.target.value })} placeholder={t("Ex. Kaze-kun")} autoComplete="off" />
              <Tip label={t("Nom au hasard")}>
                <button
                  type="button"
                  aria-label={t("Nom au hasard")}
                  onClick={() => set({ name: randomName([...taken, config.name]) })}
                  className="absolute right-1 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-control text-ink-3 transition-[color,transform] hover:bg-hover-2 hover:text-ink active:rotate-90"
                >
                  <Dices size={16} />
                </button>
              </Tip>
            </div>
          )}
        </Field>
      </div>
      <fieldset>
        <legend className="mb-1.5 flex items-baseline gap-2 text-ui font-medium">
          {t("Couleur")}
          <span className="text-caption font-normal text-muted-foreground">{COLOR_NAMES[config.color] ?? config.color}</span>
        </legend>
        <div className="flex flex-wrap items-center gap-2">
          {COLORS.map((color) => (
            <button
              type="button"
              key={color}
              aria-label={COLOR_NAMES[color]}
              title={COLOR_NAMES[color]}
              aria-pressed={config.color === color}
              onClick={() => set({ color })}
              className={cn("grid size-8 place-items-center rounded-full ring-offset-2 ring-offset-background transition-shadow", config.color === color && "ring-2 ring-foreground/70")}
              style={{ background: color, color: readableOn(color) }}
            >
              {config.color === color && <Check size={15} strokeWidth={2.5} />}
            </button>
          ))}
          {/* Couleur libre : notre sélecteur, habillé comme une pastille. */}
          <ColorPicker label={t("Couleur personnalisée")} value={config.color} presets={COLORS} onChange={(color) => set({ color })} align="start">
            <button
              type="button"
              title={t("Couleur personnalisée")}
              aria-label={t("Couleur personnalisée")}
              className={cn(
                "relative grid size-8 cursor-pointer place-items-center rounded-full border border-dashed border-border-strong text-muted-foreground ring-offset-2 ring-offset-background hover:text-foreground",
                custom && "border-solid ring-2 ring-foreground/70",
              )}
              style={custom ? { background: config.color, color: readableOn(config.color), borderColor: "transparent" } : undefined}
            >
              <Pipette size={14} />
            </button>
          </ColorPicker>
        </div>
      </fieldset>
      <LookOptions label={t("Forme")} field="shape" options={SHAPES} names={SHAPE_NAMES} config={config} set={set} />
      <LookOptions label={t("Yeux")} field="eyes" options={EYES} names={EYES_NAMES} config={config} set={set} />
      <LookOptions label={t("Bouche")} field="mouth" options={MOUTHS} names={MOUTH_NAMES} config={config} set={set} />
      <LookOptions label={t("Rendu")} field="pattern" options={LOOK_PATTERNS} names={{ ...PATTERN_NAMES, plain: t("Mat"), glow: t("Brillant") }} config={config} set={set} />
      <BannerPicker config={config} set={set} />
      {/* Changer d'âme remplace aussi les instructions tant qu'elles n'ont pas été personnalisées. */}
      <Mission value={config.type} onChange={(type) => set({ type, ...(isStockPrompt(config.prompt) ? { prompt: soulPrompt(type) } : {}) })} />
    </div>
  );
}

// `compact` : les réglages avancés (instructions, modèle) sont repliés.
// `onArena` : ouvre l'Arène, pour comparer les modèles avant d'en choisir un.
export function BehaviourFields({ config, onChange, ai, compact, onArena }: { config?: any; onChange?: (...args: any[]) => any; ai?: any; compact?: any; onArena?: () => void }) {
  const set = (patch) => onChange({ ...config, ...patch });
  const [advanced, setAdvanced] = useState(!compact);
  // Les modèles du fournisseur actif, puis ceux des autres : choisir l'un de ceux-là fait passer son fournisseur devant pour ce Pok.
  const others = (ai.others ?? []) as { id: string; name: string; models: string[] }[];
  const models = [
    { value: "", label: t("Par défaut"), hint: ai.defaultModel, lead: <ModelIcon model={ai.defaultModel} provider={ai} /> },
    ...ai.models.map((m) => ({ value: m, label: m, hint: others.length ? ai.name : undefined, lead: <ModelIcon model={m} provider={ai} /> })),
    ...others.flatMap((p) => p.models.map((m) => ({ value: `${p.id}::${m}`, label: m, hint: p.name, lead: <ModelIcon model={m} provider={p} /> }))),
  ];
  const pinned = config.provider && config.provider !== ai.id ? others.find((p) => p.id === config.provider) : null;
  const current = pinned ? `${pinned.id}::${config.model}` : ai.models.includes(config.model) ? config.model : "";
  const choose = (value: string) => {
    const [provider, model] = value.includes("::") ? value.split("::") : ["", value];
    set({ provider, model });
  };

  const advancedFields = (
    <>
      <Field label={t("Instructions")} hint={t("Données au modèle avant chaque réponse : ton, rôle, limites.")}>
        {(p) => <textarea {...p} className="field resize-y" rows={4} maxLength={2000} value={isStockPrompt(config.prompt) ? fromServer(config.prompt) : config.prompt} onChange={(e) => set({ prompt: e.target.value })} />}
      </Field>
      <SwitchRow
        title={t("Mode prudent")}
        description={t("Sans accès à tes connecteurs, à Internet ni à tes autres Poks. Les Poks du Shop commencent ainsi : désactive quand tu lui fais confiance.")}
        checked={!!config.untrusted}
        onChange={(untrusted) => set({ untrusted })}
      />
      <VoiceField config={config} set={set} />
      <Field
        label={t("Modèle")}
        hint={
          !ai.ready ? t("Configure un fournisseur IA pour choisir un modèle.")
          : pinned ? t("Ce Pok répond avec {0}. S’il ne répond pas, {1} prend le relais.", pinned.name, ai.name)
          : others.length ? t("Chaque Pok peut avoir son modèle, chez n’importe quel fournisseur branché.")
          : t("Fournisseur actif : {0}", ai.name)
        }
      >
        {(p) => (
          <div className="flex flex-col gap-2">
            <Combobox id={p.id} disabled={!ai.ready} value={current} onChange={choose} options={models} searchLabel={t("Chercher un modèle…")} />
            {onArena && ai.ready && ai.models.length + others.reduce((n, o) => n + o.models.length, 0) >= 2 && (
              <button type="button" onClick={onArena} className="flex items-center gap-1.5 self-start text-caption font-medium text-ink-2 hover:text-foreground">
                <Swords size={13} /> {t("Lequel choisir ? Compare-les dans l’Arène")}
              </button>
            )}
          </div>
        )}
      </Field>
    </>
  );

  return (
    <div className="flex flex-col gap-5">
      {compact ? (
        <div>
          <button type="button" aria-expanded={advanced} onClick={() => setAdvanced(!advanced)} className="flex items-center gap-1.5 text-ui font-medium text-muted-foreground hover:text-foreground">
            <ChevronDown size={14} className={cn("transition-transform duration-200", !advanced && "-rotate-90")} />
            {t("Options avancées")}
          </button>
          {advanced && <div className="mt-4 flex flex-col gap-5">{advancedFields}</div>}
        </div>
      ) : (
        advancedFields
      )}
    </div>
  );
}

export const PLATFORM = {
  telegram: {
    name: "Telegram",
    target: "Chat ID",
    example: "-1001234567890",
    guide: [t("Ouvre @BotFather dans Telegram et envoie /newbot."), t("Copie le token qu’il te donne."), t("Colle-le ici, ouvre ton bot dans Telegram et appuie sur Démarrer."), t("Clique sur « Vérifier le token » : ta conversation est trouvée toute seule."), t("Tu peux alors discuter avec ton Pok : texte, messages vocaux, photos, documents. Dans un groupe, il ne fait qu’envoyer.")],
    link: "https://core.telegram.org/bots/tutorial#obtain-your-bot-token",
  },
  slack: {
    name: "Slack",
    target: t("Ton ID de membre Slack"),
    example: "U01ABCDEF23",
    guide: [
      t("Crée une application sur api.slack.com/apps (« From scratch »), dans ton espace de travail."),
      t("Socket Mode : active-le, et crée un jeton d’application avec la permission connections:write (xapp-…)."),
      t("OAuth & Permissions : ajoute chat:write, im:write, im:history et files:read, puis installe l’application : copie le jeton du bot (xoxb-…)."),
      t("Event Subscriptions : active-les et ajoute l’évènement message.im. App Home : autorise les messages privés."),
      t("Ton profil Slack → ⋯ → « Copier l’ID du membre » : colle-le plus bas, puis écris à l’application en message privé."),
    ],
    link: "https://api.slack.com/apis/socket-mode",
  },
  teams: {
    name: "Teams",
    target: t("Ton ID d’objet Microsoft Entra"),
    example: "00000000-0000-0000-0000-000000000000",
    guide: [
      t("Dans le portail Azure, crée une ressource « Azure Bot » (locataire unique) : note l’ID de l’application et l’ID du locataire."),
      t("Dans « Gérer le mot de passe », crée un secret client : copie sa valeur ici."),
      t("Colle l’adresse de messagerie affichée plus bas dans « Configuration » du bot, puis ajoute le canal Microsoft Teams."),
      t("Cette adresse doit être joignable depuis Internet (nom de domaine en HTTPS, ou Tailscale Funnel)."),
      t("Ton ID d’objet : Microsoft Entra → Utilisateurs → ton profil. Écris ensuite à ton bot dans Teams : s’il ne te reconnaît pas, il te donne ton identifiant."),
    ],
    link: "https://learn.microsoft.com/azure/bot-service/bot-service-quickstart-registration",
  },
  discord: {
    name: "Discord",
    target: t("ID du salon"),
    example: "123456789012345678",
    guide: [t("Crée une application sur le Developer Portal, onglet Bot."), t("Copie le token du bot et invite-le sur ton serveur."), t("Active le mode développeur, puis clic droit sur le salon → Copier l’identifiant."), t("Invite-le avec les permissions « Gérer les rôles » et « Changer le pseudo » : il prend le nom, l’avatar et un rôle à la couleur du Pok."), t("Pour lui parler, mentionne-le (@Nom) : dans un salon partagé, seul le Pok mentionné répond. Il peut ajouter des boutons, menus, formulaires et images à ses réponses."), t("Pour faire débattre plusieurs Poks, mentionne d’abord celui qui mène : « @Prime, demande à @Nova et @Pixel ce qu’ils en pensent ».")],
    link: "https://discord.com/developers/applications",
  },
};

// value : null (désactivé) ou { token, target }.
// keepToken : un bot est déjà connecté ; laisser le token vide garde l’actuel.
export function ChannelFields({ platform, value, onChange, keepToken = false, agentId }: { platform?: any; value?: any; onChange?: (...args: any[]) => any; keepToken?: any; agentId?: string }) {
  const info = PLATFORM[platform];
  const [check, setCheck] = useState(null);
  const [guide, setGuide] = useState(false);

  async function verify() {
    setCheck({ busy: true });
    try {
      const { botName, chats } = await api("bots/verify", "POST", { platform, token: value.token, appToken: value.appToken, appId: value.appId, tenant: value.tenant });
      setCheck({ ok: true, text: t("Bot trouvé : {0}", botName), chats });
      if (chats.length === 1 && !value.target) onChange({ ...value, target: chats[0].id });
    } catch (e) {
      setCheck({ ok: false, text: e.message });
    }
  }

  return (
    <div className="rounded-card border border-border">
      <label className="flex cursor-pointer items-center gap-3 p-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-control" style={{ background: `${SERVICE_COLORS[platform]}22`, color: SERVICE_COLORS[platform] }}>
          <ServiceIcon service={platform} size={18} />
        </span>
        <span className="flex-1">
          <span className="block font-medium">{t("Bot")} {info.name}</span>
          <span className="block text-caption text-muted-foreground">{value ? t("Les messages de ce Pok arriveront ici.") : t("Désactivé")}</span>
        </span>
        <Switch checked={!!value} onChange={(on) => onChange(on ? { token: "", ...(platform === "slack" ? { appToken: "" } : {}), ...(platform === "teams" ? { appId: "", tenant: "" } : {}), target: "" } : null)} aria-label={t("Bot {0}", info.name)} />
      </label>
      {value && (
        <div className="flex flex-col gap-4 border-t border-border p-4">
          <div>
            <button type="button" aria-expanded={guide} onClick={() => setGuide(!guide)} className="flex items-center gap-1.5 text-caption font-medium text-brand-text hover:underline">
              <ChevronDown size={12} className={cn("transition-transform", !guide && "-rotate-90")} />
              {t("Comment obtenir un token ?")}
            </button>
            {guide && (
              <ol className="mt-2 flex list-decimal flex-col gap-1 pl-5 text-caption text-muted-foreground">
                {info.guide.map((step) => <li key={step}>{step}</li>)}
                <li className="list-none">
                  <a href={info.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand-text hover:underline">
                    {t("Documentation")} {info.name} <ExternalLink size={12} />
                  </a>
                </li>
              </ol>
            )}
          </div>
          {platform === "teams" && (
            <>
              <Field label={t("ID de l’application (client)")}>{(p) => <input {...p} className="field" value={value.appId ?? ""} placeholder="00000000-0000-0000-0000-000000000000" onChange={(e) => (setCheck(null), onChange({ ...value, appId: e.target.value }))} />}</Field>
              <Field label={t("ID du locataire (tenant)")}>{(p) => <input {...p} className="field" value={value.tenant ?? ""} placeholder="00000000-0000-0000-0000-000000000000" onChange={(e) => (setCheck(null), onChange({ ...value, tenant: e.target.value }))} />}</Field>
              <Field label={t("Adresse de messagerie du bot")} hint={t("À coller dans la configuration du bot Azure.")}>{(p) => <input {...p} className="field" readOnly value={`${typeof window === "undefined" ? "" : window.location.origin}/api/teams/${agentId ?? ""}`} onFocus={(e) => e.target.select()} />}</Field>
            </>
          )}
          <Field label={platform === "teams" ? t("Secret de l’application") : t("Token du bot")} hint={keepToken ? t("Laisse vide pour garder le token actuel.") : undefined}>
            {(p) => (
              <SecretInput
                {...p}
                autoComplete="off"
                placeholder={keepToken ? t("Inchangé") : undefined}
                value={value.token}
                onChange={(e) => {
                  setCheck(null);
                  onChange({ ...value, token: e.target.value });
                }}
              />
            )}
          </Field>
          {platform === "slack" && (
            <Field label={t("Jeton d’application (xapp-…)")} hint={keepToken ? t("Laisse vide pour garder le jeton actuel.") : undefined}>
              {(p) => (
                <SecretInput
                  {...p}
                  autoComplete="off"
                  placeholder={keepToken ? t("Inchangé") : undefined}
                  value={value.appToken ?? ""}
                  onChange={(e) => {
                    setCheck(null);
                    onChange({ ...value, appToken: e.target.value });
                  }}
                />
              )}
            </Field>
          )}
          <Field label={info.target}>
            {(p) => <input {...p} className="field" value={value.target} placeholder={info.example} inputMode={platform === "slack" || platform === "teams" ? "text" : "numeric"} onChange={(e) => onChange({ ...value, target: e.target.value })} />}
          </Field>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" onClick={verify} disabled={!value.token || (platform === "slack" && !keepToken && !value.appToken) || (platform === "teams" && !(value.appId && value.tenant))} busy={check?.busy}>{t("Vérifier le token")}</Button>
            {check?.text && <span role="status" className={cn("text-caption", check.ok ? "text-success" : "text-destructive")}>{check.text}</span>}
            {check?.chats?.map((c) => (
              <Button key={c.id} size="sm" variant={c.id === value.target ? "primary" : undefined} onClick={() => onChange({ ...value, target: c.id })}>{c.id === value.target ? t("C’est toi : {0} ✓", c.name) : t("C’est toi : {0} ?", c.name)}</Button>
            ))}
            {platform === "telegram" && check?.ok && !check.chats.length && !value.target && <span className="basis-full text-caption text-muted-foreground">{t("Ouvre ton bot dans Telegram, appuie sur Démarrer, puis vérifie à nouveau.")}</span>}
          </div>
        </div>
      )}
    </div>
  );
}

// La voix du Pok, si un serveur de voix est branché. Vide : une voix choisie d'après son nom.
function VoiceField({ config, set }: { config: any; set: (patch: any) => void }) {
  const status = useVoiceStatus();
  if (!status.speaks || !status.voices.length) return null;
  const name = config.name || t("ton Pok");
  // L'essai se dit dans la langue de la voix.
  const hello = (lang?: string) => (lang === "en" ? `Hello, I’m ${name}.` : `Bonjour, je suis ${name}.`);
  return (
    <>
    <SwitchRow
      title={t("Répondre à son nom")}
      description={t("En mains libres, dis sa phrase puis ta question : il répond à voix haute.")}
      checked={!!config.wake}
      onChange={(on) => set({ wake: on ? `Hey ${config.name}`.trim() : "" })}
    />
    {!!config.wake && (
      <Field label={t("Phrase de réveil")}>
        {(p) => <input {...p} className="field" maxLength={40} value={config.wake} onChange={(e) => set({ wake: e.target.value })} />}
      </Field>
    )}
    <Field label={t("Voix")} hint={t("Celle qu’il a quand il te parle à voix haute.")}>
      {(p) => (
        <div className="flex gap-2">
          <Combobox
            id={p.id}
            className="flex-1"
            value={config.voice ?? ""}
            onChange={(voice) => set({ voice })}
            options={[{ value: "", label: t("Choisie d’après son nom") }, ...status.voices.map((v) => ({ value: v.id, label: v.lang ? `${v.label} · ${LANGUAGES.find((l) => l.id === v.lang)?.label ?? v.lang}` : v.label }))]}
            searchLabel={t("Chercher une voix…")}
          />
          <Button onClick={() => fetch("/api/voice/speak", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: hello(status.voices.find((v) => v.id === (config.voice || status.default))?.lang), voice: config.voice || status.default }) }).then((r) => r.blob()).then((b) => new Audio(URL.createObjectURL(b)).play())}>
            {t("Écouter")}
          </Button>
        </div>
      )}
    </Field>
    </>
  );
}
