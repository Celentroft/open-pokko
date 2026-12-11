"use client";

import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { speakAloud, refreshVoice } from "@/components/agents/voice";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/feedback";
import { Field, SecretInput } from "@/components/ui/field";
import { SectionTitle } from "@/components/ui/page";
import { api } from "@/lib/client";

// Le serveur qui donne une voix aux Poks et leur permet de t'entendre.
export function VoicePanel() {
  const [state, setState] = useState<any>(null);
  const [url, setUrl] = useState("");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState("");
  const toast = useToast();

  async function load() {
    const status = await api("voice");
    setState(status);
    setUrl(status.url ?? "");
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
      toast("Voix branchée");
    } catch (error) {
      toast("Impossible de brancher la voix", { tone: "error", detail: error.message });
    }
    setBusy("");
  }

  async function remove() {
    setBusy("remove");
    await api("voice", "DELETE").catch(() => {});
    await refreshVoice();
    await load();
    setBusy("");
    toast("Voix retirée");
  }

  return (
    <div className="flex flex-col gap-6">
      <SectionTitle>Voix</SectionTitle>
      <p className="text-muted-foreground">
        Tes Poks parlent à voix haute et t’entendent, gratuitement et chez toi. Il faut un petit serveur de voix, <strong>Pokko Chirp</strong> : il ne consomme presque rien tant que personne ne parle.
      </p>
      <a href="https://github.com/open-pokko/chirp" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 self-start text-ui font-medium text-brand hover:underline">
        Installer Pokko Chirp <ExternalLink size={14} />
      </a>
      <form onSubmit={save} className="flex max-w-[520px] flex-col gap-4">
        <Field label="Adresse du serveur de voix" hint="Celle de Chirp, ou de tout serveur qui parle comme l’API audio d’OpenAI.">
          {(p) => <input {...p} required className="field" placeholder="http://127.0.0.1:8000/v1" value={url} onChange={(e) => setUrl(e.target.value)} />}
        </Field>
        <Field label="Jeton (facultatif)" hint={state?.hasToken ? "Un jeton est déjà enregistré : laisse vide pour le garder." : undefined}>
          {(p) => <SecretInput {...p} autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} />}
        </Field>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" variant="primary" busy={busy === "save"}>{state?.enabled ? "Enregistrer" : "Brancher"}</Button>
          {state?.enabled && (
            <>
              <Button onClick={() => speakAloud("Bonjour ! Je suis ta nouvelle voix. Tu m’entends bien ?", { agentId: "", server: true })}>Écouter un essai</Button>
              <Button variant="danger" busy={busy === "remove"} onClick={remove}>Retirer</Button>
            </>
          )}
        </div>
      </form>
      {state?.enabled && (
        <p className="text-caption text-muted-foreground">
          {state.voices.length ? `${state.voices.length} voix disponibles : choisis celle de chaque Pok dans ses réglages.` : "Ce serveur ne donne pas la liste de ses voix : chaque Pok aura la voix par défaut."}
        </p>
      )}
    </div>
  );
}
