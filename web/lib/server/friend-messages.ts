import { inLang } from "./lang";
import { zone } from "./free-time";

// Ce qu'un ami reçoit sur Discord. Un seul endroit écrit ces textes : la carte montrée à l'utilisateur avant
// l'envoi et le message envoyé sortent de la même fonction, seule l'écriture des heures change.

export type Ask = { lang: string; owner: string; pok: string; what: string; minutes: number; slots: { start: number }[]; until: number };
type Show = (time: number, how: "full" | "hour") => string;

const words = (lang: string, key: string, ...values: unknown[]) => inLang(lang, key).replace(/\{(\d+)\}/g, (hole, i) => (i in values ? String(values[i]) : hole));
const locale = (lang: string) => (lang === "en" ? "en-GB" : "fr-FR");

// Discord écrit l'heure dans le fuseau et la langue de celui qui lit.
export const onDiscord: Show = (time, how) => `<t:${Math.floor(time / 1000)}:${how === "full" ? "F" : "t"}>`;
// Pour la carte : à l'heure de l'instance.
export const onCard = (lang: string): Show => (time, how) =>
  new Date(time).toLocaleString(locale(lang), { timeZone: zone(), ...(how === "full" ? { weekday: "long", day: "numeric", month: "long" } : {}), hour: "2-digit", minute: "2-digit" });

export const duration = (minutes: number) => [minutes >= 60 && `${Math.floor(minutes / 60)} h`, minutes % 60 && (minutes >= 60 ? String(minutes % 60).padStart(2, "0") : `${minutes} min`)].filter(Boolean).join(" ");

// Un mot choisi par l'utilisateur ou son modèle, écrit chez quelqu'un d'autre : ni lien, ni mise en forme, ni mention.
export const harmless = (text: unknown, max: number) =>
  String(text ?? "").replace(/\b(?:https?:\/\/|www\.|discord\.gg\/)\S*/gi, " ").replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}*_~`|<>[\]\\#@]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, max).trim();
// Un nom : des lettres et des chiffres, rien d'autre.
export const harmlessName = (text: unknown, max = 30) => harmless(String(text ?? "").replace(/[^\p{L}\p{M}\p{N} .'’-]/gu, " "), max);

// ── Les textes ──

export function askText(ask: Ask, show: Show) {
  const say = (key: string, ...values: unknown[]) => words(ask.lang, key, ...values);
  const bold = show === onDiscord ? (text: string) => `**${text}**` : (text: string) => text;
  return {
    head: `${bold(say("{0} te propose : {1}", ask.owner, ask.what))} (${duration(ask.minutes)})\n${say("Quand peux-tu ? Coche tout ce qui te va dans le menu, puis « Envoyer ma réponse ».")}`,
    slots: ask.slots.map((s, i) => `${i + 1}. ${show(s.start, "full")}`).join("\n"),
    tail: `${say("Réponse possible jusqu’au {0}. {1} verra seulement les moments cochés.", show(ask.until, "full"), ask.owner)}\n${show === onDiscord ? "-# " : ""}${say("Message de {0}, l’assistant IA de {1}. Réponds avec les boutons.", ask.pok, ask.owner)}`,
  };
}
export const buttons = (lang: string) => ["Envoyer ma réponse", "Aucun ne me va", "Ne plus me contacter"].map((b) => inLang(lang, b));
export const setText = (ask: Ask, slot: number, show: Show) => words(ask.lang, "C’est calé avec {0} : {1}, {2}.", ask.owner, ask.what, show(ask.slots[slot].start, "full"));
export const offText = (ask: Ask) => words(ask.lang, "{0} a annulé : {1}. Tu n’as rien à faire.", ask.owner, ask.what);

// ── Les messages Discord ──

// Pas d'aperçu de lien, et jamais de notification pour quelqu'un d'autre.
const quiet = { flags: 1 << 2, allowed_mentions: { parse: [] } };
const button = (label: string, custom_id: string, style = 2, disabled = false) => ({ type: 2, style, label, custom_id, disabled });
const STOP = "qf:stop";
const stopRow = (lang: string) => [{ type: 1, components: [button(buttons(lang)[2], STOP)] }];

// Un message simple, avec toujours de quoi dire stop.
export const note = (lang: string, text: string, stop = true) => ({ ...quiet, content: text, components: stop ? stopRow(lang) : [] });

// La question. `draft` : ce qui est coché mais pas encore envoyé. Un moment passé ne se coche plus.
export function askMessage(ask: Ask, key: string, draft: number[] = [], now = Date.now()) {
  const { head, slots, tail } = askText(ask, onDiscord);
  const [send, none, stop] = buttons(ask.lang);
  const when = (time: number, how: Intl.DateTimeFormatOptions) => new Date(time).toLocaleString(locale(ask.lang), { timeZone: zone(), ...how });
  const options = ask.slots.flatMap((s, i) =>
    s.start <= now ? [] : [{
      value: String(i),
      label: `${i + 1}. ${when(s.start, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`,
      // Les étiquettes d'un menu ne changent pas de fuseau : on dit lequel.
      description: words(ask.lang, "jusqu’à {0}, heure de {1}", when(s.start + ask.minutes * 60_000, { hour: "2-digit", minute: "2-digit" }), (zone().split("/").at(-1) ?? "").replace(/_/g, " ")),
      default: draft.includes(i),
    }],
  );
  const ready = draft.length ? `\n\n**${words(ask.lang, "Pas encore envoyé : appuie sur « Envoyer ma réponse ».")}**` : "";
  return {
    ...quiet,
    content: `${head}\n${slots}\n${tail}${ready}`,
    components: [
      { type: 1, components: [{ type: 3, custom_id: `qf:pick:${key}`, placeholder: words(ask.lang, "Je peux…"), min_values: 1, max_values: options.length, options }] },
      { type: 1, components: [button(send, `qf:send:${key}`, 3, !draft.length), button(none, `qf:none:${key}`), button(stop, STOP)] },
    ],
  };
}

// Le premier message d'une conversation. L'ami sait dès le début qu'il parle à une IA, et à qui va ce qu'il écrit.
export function talkText({ lang, owner, pok, message, hello }: { lang: string; owner: string; pok: string; message: string; hello: boolean }) {
  return {
    body: hello ? `${words(lang, "Salut ! C’est {0}, l’assistant IA de {1}.", pok, owner)}\n${message}` : message,
    foot: words(lang, "Une IA lit tes réponses ici et les transmet à {0}.", owner),
  };
}
export const stopLabel = (lang: string) => buttons(lang)[2];

export const answeredMessage = (ask: Ask, answer: number[]) =>
  note(
    ask.lang,
    answer.length
      ? `✅ **${words(ask.lang, "Envoyé à {0} : {1}", ask.owner, ask.what)}**\n${words(ask.lang, "Tu peux :")}\n${answer.map((i) => `• ${onDiscord(ask.slots[i].start, "full")}`).join("\n")}\n${words(ask.lang, "{0} choisit, et je t’écris ici si c’est calé.", ask.owner)}`
      : `✅ ${words(ask.lang, "C’est dit à {0} : aucun de ces moments ne te va.", ask.owner)}`,
  );
export const closedMessage = (lang: string) => note(lang, inLang(lang, "Cette question n’est plus ouverte. Aucune réponse n’a été envoyée."));
export const stoppedMessage = (lang: string) => note(lang, inLang(lang, "C’est noté : je ne t’écrirai plus. Si tu changes d’avis un jour, il faudra m’envoyer un nouveau code ici."), false);
export const welcomeMessage = (lang: string, owner: string) =>
  note(lang, words(lang, "C’est fait. {0} pourra te poser des questions ici par mon intermédiaire. Je suis une IA : je lis tes réponses et je les lui transmets. Écris « stop » pour tout arrêter.", owner));
export const deafMessage = (lang: string, owner: string) => note(lang, words(lang, "Je n’ai pas de question de {0} en ce moment, donc je n’ai pas lu ton message. Pour une date proposée plus haut, sers-toi des boutons.", owner));
export const strangerMessage = (lang: string) => note(lang, inLang(lang, "Je ne discute qu’avec les personnes de mon serveur. Si on t’a donné un code, envoie-le-moi ici, seul dans ton message."), false);
export const wrongCodeMessage = (lang: string) => note(lang, inLang(lang, "Ce code ne marche pas, ou plus. Demandes-en un autre à la personne qui te l’a donné."), false);
