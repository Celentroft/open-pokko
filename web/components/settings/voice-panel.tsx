"use client";

import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { speakAloud, refreshVoice } from "@/components/agents/voice";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/feedback";
import { Field, SecretInput } from "@/components/ui/field";
import { api } from "@/lib/client";
import { t } from "@/lib/i18n";

// Les services de transcription les plus courants : adresse et modèle prêts à remplir.
const CLOUD = [
  { name: "Groq", url: "https://api.groq.com/openai/v1", model: "whisper-large-v3-turbo" },
  { name: "OpenAI", url: "https://api.openai.com/v1", model: "whisper-1" },
];

// Le serveur qui donne une voix aux Poks et leur permet de t'entendre.
export function VoicePanel() {
  const [state, setState] = useState<any>(null);
  const [url, setUrl] = useState("");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState("");
  const [cloud, setCloud] = useState({ url: "", token: "", model: "" });
  const toast = useToast();

  async function load() {
    const status = await api("voice");
    setState(status);
    setUrl(status.url ?? "");
    setCloud({ url: status.stt?.url ?? "", token: "", model: status.stt?.model ?? "" });
  }
  useEffect(() => {
    load().catch(() => {});
  }, []);

  async function save(e) {
    e.preventDefault();
    setBusy("save");
    try {
      await api("voice", "PUT", { url, ...(token ? { token } : {}) });
      setToken("");
      await refreshVoice();
      await load();
      toast(t("Voix branchée"));
    } catch (error) {
      toast(t("Impossible de brancher la voix"), { tone: "error", detail: error.message });
    }
    setBusy("");
  }

  async function saveCloud(e) {
    e.preventDefault();
    setBusy("cloud");
    try {
      await api("voice", "PUT", { stt: { url: cloud.url, model: cloud.model, ...(cloud.token ? { token: cloud.token } : {}) } });
      await refreshVoice();
      await load();
      toast(t("Reconnaissance vocale branchée"));
    } catch (error) {
      toast(t("Impossible de brancher la reconnaissance vocale"), { tone: "error", detail: error.message });
    }
    setBusy("");
  }

  async function removeCloud() {
    setBusy("cloud-remove");
    await api("voice", "DELETE", { stt: true }).catch(() => {});
    await refreshVoice();
    await load();
    setBusy("");
    toast(t("Reconnaissance vocale retirée"));
  }

  async function remove() {
    setBusy("remove");
    await api("voice", "DELETE").catch(() => {});
    await refreshVoice();
    await load();
    setBusy("");
    toast(t("Voix retirée"));
  }

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-4">
        <h3 className="text-body font-semibold">{t("Reconnaissance vocale dans le cloud")}</h3>
        <p className="text-muted-foreground">
          {t("Pour que tes Poks t’entendent sans installer de serveur : Whisper chez Groq, OpenAI ou tout service qui parle comme l’API audio d’OpenAI. Seul ce que tu dictes lui est envoyé : le mot de réveil des mains libres reste sur ton serveur de voix.")}
        </p>
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("Préréglages")}>
          {CLOUD.map((c) => (
            <Button key={c.name} size="sm" onClick={() => setCloud({ ...cloud, url: c.url, model: c.model })}>{c.name}</Button>
          ))}
        </div>
        <form onSubmit={saveCloud} className="flex flex-col gap-4">
          <Field label={t("Adresse du service")}>
            {(p) => <input {...p} required className="field" placeholder="https://api.groq.com/openai/v1" value={cloud.url} onChange={(e) => setCloud({ ...cloud, url: e.target.value })} />}
          </Field>
          <Field label={t("Modèle de transcription")}>
            {(p) => <input {...p} required className="field" placeholder="whisper-large-v3-turbo" value={cloud.model} onChange={(e) => setCloud({ ...cloud, model: e.target.value })} />}
          </Field>
          <Field label={t("Clé API")} hint={state?.stt?.hasToken ? t("Une clé est déjà enregistrée : laisse vide pour la garder.") : t("Chiffrée et stockée sur ton serveur uniquement.")}>
            {(p) => <SecretInput {...p} autoComplete="off" value={cloud.token} onChange={(e) => setCloud({ ...cloud, token: e.target.value })} />}
          </Field>
          <div className="flex flex-wrap gap-3">
            <Button type="submit" variant="primary" busy={busy === "cloud"}>{state?.cloud ? t("Enregistrer") : t("Brancher")}</Button>
            {state?.cloud && <Button variant="danger" busy={busy === "cloud-remove"} onClick={removeCloud}>{t("Retirer")}</Button>}
          </div>
        </form>
      </section>
      <section className="flex flex-col gap-6">
      <h3 className="text-body font-semibold">{t("Serveur de voix chez toi")}</h3>
      <p className="text-muted-foreground">
        {t("Tes Poks parlent à voix haute et t’entendent, gratuitement et chez toi. Il faut un petit serveur de voix,")} <strong>{t("Pokko Chirp")}</strong>{t(" : il ne consomme presque rien tant que personne ne parle.")}
      </p>
      <a href="https://github.com/open-pokko/chirp" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 self-start text-ui font-medium text-foreground underline-offset-2 hover:underline">
        {t("Installer Pokko Chirp")} <ExternalLink size={14} />
      </a>
      <form onSubmit={save} className="flex flex-col gap-4">
        <Field label={t("Adresse du serveur de voix")} hint={t("Celle de Chirp, ou de tout serveur qui parle comme l’API audio d’OpenAI.")}>
          {(p) => <input {...p} required className="field" placeholder="http://127.0.0.1:8000/v1" value={url} onChange={(e) => setUrl(e.target.value)} />}
        </Field>
        <Field label={t("Jeton (facultatif)")} hint={state?.hasToken ? t("Un jeton est déjà enregistré : laisse vide pour le garder.") : undefined}>
          {(p) => <SecretInput {...p} autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} />}
        </Field>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" variant="primary" busy={busy === "save"}>{state?.speaks ? t("Enregistrer") : t("Brancher")}</Button>
          {state?.speaks && (
            <>
              <Button onClick={() => speakAloud(t("Bonjour ! Je suis ta nouvelle voix. Tu m’entends bien ?"), { agentId: "", server: true })}>{t("Écouter un essai")}</Button>
              <Button variant="danger" busy={busy === "remove"} onClick={remove}>{t("Retirer")}</Button>
            </>
          )}
        </div>
      </form>
      {state?.speaks && (
        <p className="text-caption text-muted-foreground">
          {state.voices.length ? t("{0} voix disponibles : choisis celle de chaque Pok dans ses réglages.", state.voices.length) : t("Ce serveur ne donne pas la liste de ses voix : chaque Pok aura la voix par défaut.")}
        </p>
      )}
      </section>
    </div>
  );
}
