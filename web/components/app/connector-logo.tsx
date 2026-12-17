import { CalendarDays, FolderOpen, Mail, NotebookText, Plug, Server } from "lucide-react";
import airtable from "./logos/airtable.svg";
import atlassian from "./logos/atlassian.svg";
import braveSearch from "./logos/brave-search.png";
import buildkite from "./logos/buildkite.svg";
import calendly from "./logos/calendly.svg";
import canva from "./logos/canva.jpg";
import clickup from "./logos/clickup.svg";
import cloudflare from "./logos/cloudflare.svg";
import coda from "./logos/coda.svg";
import coingecko from "./logos/coingecko.png";
import context7 from "./logos/context7.png";
import datagouv from "./logos/datagouv.png";
import deepwiki from "./logos/deepwiki.png";
import exa from "./logos/exa.svg";
import fireflies from "./logos/fireflies.png";
import github from "./logos/github.png";
import gitlab from "./logos/gitlab.svg";
import globalping from "./logos/globalping.png";
import gmail from "./logos/gmail.png";
import googleCalendar from "./logos/google-calendar.png";
import google from "./logos/google.png";
import googleBigquery from "./logos/google-bigquery.svg";
import googleChat from "./logos/google-chat.png";
import googleClassroom from "./logos/google-classroom.png";
import googleContacts from "./logos/google-contacts.png";
import googleMaps from "./logos/google-maps.png";
import googleDocs from "./logos/google-docs.png";
import googleDrive from "./logos/google-drive.png";
import googleSheets from "./logos/google-sheets.png";
import googleSlides from "./logos/google-slides.png";
import googleTasks from "./logos/google-tasks.png";
import granola from "./logos/granola.png";
import homeAssistant from "./logos/home-assistant.svg";
import huggingface from "./logos/huggingface.png";
import intercom from "./logos/intercom.svg";
import jellyfin from "./logos/jellyfin.svg";
import kiwi from "./logos/kiwi.png";
import linear from "./logos/linear.jpg";
import make from "./logos/make.svg";
import mem from "./logos/mem.png";
import microsoftLearn from "./logos/microsoft-learn.png";
import miro from "./logos/miro.svg";
import monday from "./logos/monday.svg";
import neon from "./logos/neon.svg";
import netlify from "./logos/netlify.svg";
import notion from "./logos/notion.png";
import ntfy from "./logos/ntfy.svg";
import paypal from "./logos/paypal.svg";
import posthog from "./logos/posthog.svg";
import readwise from "./logos/readwise.png";
import semgrep from "./logos/semgrep.png";
import sentry from "./logos/sentry.svg";
import slack from "./logos/slack.svg";
import steam from "./logos/steam.svg";
import stripe from "./logos/stripe.svg";
import supabase from "./logos/supabase.svg";
import tailscale from "./logos/tailscale.svg";
import ticktick from "./logos/ticktick.svg";
import todoist from "./logos/todoist.svg";
import trello from "./logos/trello.svg";
import trivago from "./logos/trivago.svg";
import vercel from "./logos/vercel.svg";
import webflow from "./logos/webflow.svg";
import wix from "./logos/wix.svg";
import wordpress from "./logos/wordpress.svg";
import zapier from "./logos/zapier.svg";

// Logos officiels, en couleur (icônes des services ; tracés : gilbarbara/logos et Simple Icons, CC0).
const LOGOS: Record<string, { src: string }> = {
  airtable,
  atlassian,
  "brave-search": braveSearch,
  buildkite,
  calendly,
  canva,
  clickup,
  cloudflare,
  coda,
  coingecko,
  context7,
  datagouv,
  deepwiki,
  exa,
  fireflies,
  github,
  gitlab,
  globalping,
  gmail,
  "google-calendar": googleCalendar,
  google,
  "google-bigquery": googleBigquery,
  "google-chat": googleChat,
  "google-classroom": googleClassroom,
  "google-contacts": googleContacts,
  "google-maps": googleMaps,
  "google-docs": googleDocs,
  "google-drive": googleDrive,
  "google-sheets": googleSheets,
  "google-slides": googleSlides,
  "google-tasks": googleTasks,
  granola,
  "home-assistant": homeAssistant,
  huggingface,
  intercom,
  jellyfin,
  kiwi,
  linear,
  make,
  mem,
  "microsoft-learn": microsoftLearn,
  miro,
  monday,
  neon,
  netlify,
  notion,
  ntfy,
  paypal,
  posthog,
  readwise,
  semgrep,
  sentry,
  slack,
  steam,
  stripe,
  supabase,
  tailscale,
  ticktick,
  todoist,
  trello,
  trivago,
  vercel,
  webflow,
  wix,
  wordpress,
  zapier,
};
// Ceux dont l'image remplit déjà tout son carré.
const FULL = new Set(["canva", "coda", "context7", "datagouv", "deepwiki", "granola", "intercom", "kiwi", "linear", "mem", "miro", "neon", "todoist", "trello"]);
const ICONS: Record<string, any> = { files: FolderOpen, servers: Server, mail: Mail, "calendar-link": CalendarDays, den: NotebookText };

// Le logo d'un service ; une icône pour ce qui n'a pas de marque.
export function ConnectorLogo({ id, size = 40 }: { id?: string | null; size?: number }) {
  const logo = id ? LOGOS[id] : null;
  const Icon = ICONS[id ?? ""] ?? Plug;
  return (
    <span aria-hidden className="grid shrink-0 place-items-center overflow-hidden rounded-control bg-[#F4F4F5] text-[#18181B]" style={{ width: size, height: size }}>
      {logo ? <img src={logo.src} alt="" loading="lazy" className="size-full object-contain" style={FULL.has(id) ? undefined : { padding: size * 0.18 }} /> : <Icon size={size * 0.5} />}
    </span>
  );
}
