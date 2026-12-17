import { t } from "@/lib/i18n";
// La marketplace : des services prêts à brancher. Ajouter un connecteur = ajouter une fiche ici
// (et son logo dans components/app/logos). Quatre façons de brancher :
// - `http` / `stdio` : un serveur MCP, par son adresse ou par une commande. Avec `login`, on se connecte avec son compte ;
// - `service` : une API qu'Open-Pokko appelle lui-même (lib/server/services) ;
// - `oauth` : un service Google (lib/server/google.ts) ;
// - `ssh` : les serveurs de l'utilisateur.
// `{token}` dans une adresse, un en-tête ou une variable est remplacé par ce que l'utilisateur saisit.

type FieldSpec = { key: string; label: string; placeholder?: string; hint?: string; secret?: boolean; optional?: boolean };
type Way = {
  transport: "http" | "stdio" | "oauth" | "service" | "ssh";
  url?: string;
  headers?: Record<string, string>;
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  fields?: FieldSpec[];
  help?: { text: string; url: string };
};

export type Connector = Way & {
  id: string;
  name: string;
  tagline: string;
  category: string;
  // On s'y connecte avec son compte, chez le service : aucune clé à copier.
  login?: boolean;
  // Entrer avec une clé à la place du compte.
  key?: Way;
  // Comment obtenir ce qu'on demande, étape par étape.
  steps?: string[];
  // Ne fait que lire des données publiques : ses outils s'utilisent sans validation.
  readOnly?: boolean;
  // Outils d'écriture qui s'utilisent sans demander (la mémoire d'un Pok doit grandir toute seule).
  autoTools?: string[];
  // Peut être branché plusieurs fois (plusieurs agendas, plusieurs boîtes mail).
  many?: boolean;
};

const token = (label: string, placeholder: string) => [{ key: "token", label, placeholder, secret: true }];
// Un serveur MCP public où l'on se connecte avec son compte.
const account = (id: string, name: string, tagline: string, category: string, url: string, more: Partial<Connector> = {}): Connector => ({ id, name, tagline, category, transport: "http", login: true, url, ...more });

const DAILY = t("Au quotidien");
const GOOGLE = t("Avec ton compte Google");
const HOME = t("Maison et loisirs");
const TEAM = t("Équipe et projets");
const SHOP = t("Site et boutique");
const DEV = t("Code et serveurs");
const KNOWLEDGE = t("Savoir et données");
const AUTOMATION = t("Automatisation");
const MINE = t("Sur ton serveur");

// Crée le bot Slack avec les bons droits, déjà cochés.
const SLACK_APP = `https://api.slack.com/apps?new_app=1&manifest_json=${encodeURIComponent(
  JSON.stringify({
    display_information: { name: "Pokko" },
    features: { bot_user: { display_name: "Pokko", always_online: true } },
    oauth_config: { scopes: { bot: ["channels:read", "channels:history", "groups:read", "groups:history", "chat:write", "users:read"] } },
  }),
)}`;

export const CATALOG: Connector[] = [
  {
    id: "mail",
    name: t("Boîte mail"),
    tagline: t("iCloud, Yahoo, Orange, Free, OVH… : chercher, lire, préparer et envoyer."),
    category: DAILY,
    transport: "service",
    many: true,
    fields: [
      { key: "address", label: t("Adresse mail"), placeholder: "moi@exemple.fr" },
      { key: "password", label: t("Mot de passe d’application"), secret: true },
      { key: "imap", label: t("Serveur de réception"), placeholder: "imap.exemple.fr", hint: t("Vide : trouvé tout seul."), optional: true },
      { key: "smtp", label: t("Serveur d’envoi"), placeholder: "smtp.exemple.fr", optional: true },
    ],
    steps: [t("Chez Apple, Google ou Yahoo, crée un « mot de passe d’application » dans la sécurité de ton compte."), t("Chez les autres, ton mot de passe habituel suffit souvent.")],
    help: { text: t("Créer un mot de passe d’application Apple"), url: "https://account.apple.com/account/manage" },
  },
  {
    id: "calendar-link",
    name: t("Agenda par lien"),
    tagline: t("Outlook, iCloud, Pronote, Moodle… : n’importe quel agenda qui donne un lien iCal."),
    category: DAILY,
    transport: "service",
    many: true,
    fields: [
      { key: "label", label: t("Nom"), placeholder: t("Mes cours") },
      { key: "url", label: t("Lien de l’agenda"), placeholder: "https://…/calendrier.ics", secret: true },
    ],
    steps: [
      t("Outlook : Paramètres → Calendrier → Calendriers partagés → Publier, puis copie le lien ICS."),
      t("iCloud : partage le calendrier en « Calendrier public », puis copie le lien."),
      t("Pronote : Mes données → Agenda → « iCal ». Moodle : Calendrier → Exporter."),
    ],
  },
  account("todoist", "Todoist", t("Tes tâches : les voir, en ajouter, les cocher."), DAILY, "https://ai.todoist.net/mcp"),
  account("ticktick", "TickTick", t("Tes listes et tes tâches TickTick."), DAILY, "https://mcp.ticktick.com"),
  account("notion", "Notion", t("Lis et écris dans tes pages Notion."), DAILY, "https://mcp.notion.com/mcp", {
    key: {
      transport: "stdio",
      command: "npx",
      args: ["-y", "@notionhq/notion-mcp-server@2"],
      env: { NOTION_TOKEN: "{token}" },
      fields: token(t("Secret de l’intégration"), t("ntn_…")),
      help: { text: t("Créer une intégration Notion"), url: "https://www.notion.so/profile/integrations" },
    },
  }),
  account("canva", "Canva", t("Crée et retrouve tes visuels Canva."), DAILY, "https://mcp.canva.com/mcp"),
  account("readwise", "Readwise", t("Tes surlignages et tes lectures à reprendre."), DAILY, "https://mcp2.readwise.io/mcp"),
  account("mem", "Mem", t("Tes notes Mem : chercher et écrire."), DAILY, "https://mcp.mem.ai/mcp"),
  {
    id: "ntfy",
    name: "ntfy",
    tagline: t("Des notifications sur ton téléphone, envoyées par un Pok."),
    category: DAILY,
    transport: "service",
    fields: [
      { key: "topic", label: t("Sujet"), placeholder: "mes-poks-8f3k2", hint: t("Un nom difficile à deviner : qui le connaît peut lire les messages.") },
      { key: "server", label: t("Serveur"), placeholder: "https://ntfy.sh", optional: true },
      { key: "token", label: t("Jeton"), secret: true, optional: true },
    ],
    help: { text: t("Installer l’application ntfy"), url: "https://ntfy.sh" },
  },
  {
    id: "google",
    name: t("Tout Google"),
    tagline: t("Agenda, Gmail, Drive, Docs, Sheets, Slides, Tasks et Contacts en une seule autorisation. Met aussi à jour les services Google déjà branchés."),
    category: GOOGLE,
    transport: "oauth",
  },
  {
    id: "google-calendar",
    name: t("Google Agenda"),
    tagline: t("Ton agenda : voir, créer et déplacer des événements."),
    category: GOOGLE,
    transport: "oauth",
  },
  {
    id: "gmail",
    name: "Gmail",
    tagline: t("Chercher et lire tes mails."),
    category: GOOGLE,
    transport: "oauth",
  },
  {
    id: "google-drive",
    name: "Google Drive",
    tagline: t("Retrouver et lire tes fichiers."),
    category: GOOGLE,
    transport: "oauth",
  },
  {
    id: "google-docs",
    name: "Google Docs",
    tagline: t("Lire, écrire et compléter tes documents."),
    category: GOOGLE,
    transport: "oauth",
  },
  {
    id: "google-sheets",
    name: "Google Sheets",
    tagline: t("Lire et remplir tes tableurs."),
    category: GOOGLE,
    transport: "oauth",
  },
  {
    id: "google-slides",
    name: "Google Slides",
    tagline: t("Lire et modifier tes présentations."),
    category: GOOGLE,
    transport: "oauth",
  },
  {
    id: "google-tasks",
    name: "Google Tasks",
    tagline: t("Ta liste de tâches : ajouter, cocher, ranger."),
    category: GOOGLE,
    transport: "oauth",
  },
  {
    id: "google-contacts",
    name: "Google Contacts",
    tagline: t("Retrouver tes contacts et en ajouter."),
    category: GOOGLE,
    transport: "oauth",
  },
  {
    id: "google-maps",
    name: "Google Maps",
    tagline: t("Lieux, météo et itinéraires (compte de facturation Google Cloud, 10 000 recherches gratuites par mois)."),
    category: GOOGLE,
    transport: "oauth",
  },
  {
    id: "google-bigquery",
    name: "BigQuery",
    tagline: t("Explorer tes données et les interroger en SQL."),
    category: GOOGLE,
    transport: "oauth",
  },
  {
    id: "google-classroom",
    name: "Google Classroom",
    tagline: t("Tes cours, devoirs et annonces."),
    category: GOOGLE,
    transport: "oauth",
  },
  {
    id: "google-chat",
    name: "Google Chat",
    tagline: t("Lire tes conversations et y répondre (compte Google Workspace)."),
    category: GOOGLE,
    transport: "oauth",
  },
  {
    id: "home-assistant",
    name: "Home Assistant",
    tagline: t("Ta maison connectée : lumières, chauffage, volets, capteurs."),
    category: HOME,
    transport: "http",
    url: "{address}/api/mcp",
    headers: { Authorization: "Bearer {token}" },
    fields: [
      { key: "address", label: t("Adresse de Home Assistant"), placeholder: "http://homeassistant.local:8123" },
      { key: "token", label: t("Jeton d’accès longue durée"), secret: true },
    ],
    steps: [t("Dans Home Assistant : Paramètres → Appareils et services → Ajouter → « Model Context Protocol Server »."), t("Puis ton profil → Sécurité → Jetons d’accès longue durée → Créer.")],
    help: { text: t("Le guide de Home Assistant"), url: "https://www.home-assistant.io/integrations/mcp_server/" },
  },
  {
    id: "jellyfin",
    name: "Jellyfin",
    tagline: t("Tes films et séries : quoi regarder, et le lancer sur la télé."),
    category: HOME,
    transport: "service",
    fields: [
      { key: "address", label: t("Adresse de Jellyfin"), placeholder: "http://192.168.1.20:8096" },
      { key: "token", label: t("Clé d’API"), secret: true },
      { key: "user", label: t("Ton nom d’utilisateur"), optional: true },
    ],
    steps: [t("Dans Jellyfin : Tableau de bord → Clés d’API → +.")],
  },
  {
    id: "steam",
    name: "Steam",
    tagline: t("Tes jeux, ton temps de jeu et tes amis en ligne."),
    category: HOME,
    transport: "service",
    fields: [
      { key: "key", label: t("Clé d’API"), secret: true },
      { key: "profile", label: t("Ta page de profil"), placeholder: "https://steamcommunity.com/id/moi" },
    ],
    help: { text: t("Obtenir une clé Steam"), url: "https://steamcommunity.com/dev/apikey" },
  },
  {
    id: "kiwi",
    name: "Kiwi.com",
    tagline: t("Cherche des vols au meilleur prix."),
    category: HOME,
    transport: "http",
    url: "https://mcp.kiwi.com",
    readOnly: true,
  },
  {
    id: "trivago",
    name: "trivago",
    tagline: t("Compare les hôtels d’une ville à tes dates."),
    category: HOME,
    transport: "http",
    url: "https://mcp.trivago.com/mcp",
    readOnly: true,
  },
  {
    id: "slack",
    name: "Slack",
    tagline: t("Résume un salon, retrouve une info, réponds à l’équipe."),
    category: TEAM,
    transport: "service",
    fields: token(t("Jeton du bot"), "xoxb-…"),
    steps: [t("Crée l’application avec le lien ci-dessous : les droits sont déjà choisis."), t("« Install to Workspace », puis copie le « Bot User OAuth Token »."), t("Dans chaque salon à lire, écris /invite @Pokko.")],
    help: { text: t("Créer l’application Slack"), url: SLACK_APP },
  },
  {
    id: "trello",
    name: "Trello",
    tagline: t("Tes tableaux : créer, déplacer et commenter des cartes."),
    category: TEAM,
    transport: "service",
    fields: [
      { key: "key", label: t("Clé d’API"), secret: true },
      { key: "token", label: t("Jeton"), secret: true },
    ],
    steps: [t("Crée un Power-Up, puis « Clé d’API » : la page donne la clé et un lien « Jeton ».")],
    help: { text: t("Ouvrir la page des Power-Ups"), url: "https://trello.com/power-ups/admin" },
  },
  account("linear", "Linear", t("Tes tickets et projets Linear."), TEAM, "https://mcp.linear.app/mcp", {
    key: {
      transport: "http",
      url: "https://mcp.linear.app/mcp",
      headers: { Authorization: "Bearer {token}" },
      fields: token(t("Clé d’API"), t("lin_api_…")),
      help: { text: t("Créer une clé Linear"), url: "https://linear.app/settings/account/security" },
    },
  }),
  account("atlassian", t("Jira et Confluence"), t("Tes tickets Jira et tes pages Confluence."), TEAM, "https://mcp.atlassian.com/v1/mcp"),
  account("clickup", "ClickUp", t("Tes tâches, documents et projets ClickUp."), TEAM, "https://mcp.clickup.com/mcp"),
  account("monday", "monday.com", t("Tes tableaux et éléments monday."), TEAM, "https://mcp.monday.com/mcp"),
  account("airtable", "Airtable", t("Lis et remplis tes bases Airtable."), TEAM, "https://mcp.airtable.com/mcp"),
  account("coda", "Coda", t("Tes documents et tableaux Coda."), TEAM, "https://coda.io/apis/mcp"),
  account("miro", "Miro", t("Lis et complète tes tableaux blancs."), TEAM, "https://mcp.miro.com/"),
  account("calendly", "Calendly", t("Tes rendez-vous et tes créneaux libres."), TEAM, "https://mcp.calendly.com"),
  account("fireflies", "Fireflies", t("Les comptes rendus de tes réunions."), TEAM, "https://api.fireflies.ai/mcp"),
  account("granola", "Granola", t("Tes notes de réunion."), TEAM, "https://mcp.granola.ai/mcp"),
  account("intercom", "Intercom", t("Les conversations avec tes clients."), TEAM, "https://mcp.intercom.com/mcp"),
  account("stripe", "Stripe", t("Paiements, clients, factures et abonnements."), SHOP, "https://mcp.stripe.com"),
  account("paypal", "PayPal", t("Transactions, factures et litiges."), SHOP, "https://mcp.paypal.com/mcp"),
  account("wordpress", "WordPress.com", t("Écris et gère les articles de ton site."), SHOP, "https://public-api.wordpress.com/wpcom/v2/mcp/v1"),
  account("wix", "Wix", t("Gère ton site et ta boutique Wix."), SHOP, "https://mcp.wix.com/mcp"),
  account("webflow", "Webflow", t("Modifie les pages et contenus de ton site."), SHOP, "https://mcp.webflow.com/mcp"),
  account("posthog", "PostHog", t("Les statistiques de ton produit."), SHOP, "https://mcp.posthog.com/mcp"),
  {
    id: "github",
    name: "GitHub",
    tagline: t("Tes dépôts, tickets et pull requests."),
    category: DEV,
    transport: "http",
    url: "https://api.githubcopilot.com/mcp/",
    headers: { Authorization: "Bearer {token}" },
    fields: token(t("Token d’accès personnel"), t("github_pat_…")),
    help: { text: t("Créer un token sur GitHub"), url: "https://github.com/settings/personal-access-tokens/new" },
  },
  account("gitlab", "GitLab", t("Tes projets, tickets et merge requests."), DEV, "https://gitlab.com/api/v4/mcp"),
  account("sentry", "Sentry", t("Les erreurs de tes applications, et leur cause."), DEV, "https://mcp.sentry.dev/mcp"),
  account("vercel", "Vercel", t("Tes projets, déploiements et journaux."), DEV, "https://mcp.vercel.com"),
  account("netlify", "Netlify", t("Tes sites et leurs déploiements."), DEV, "https://netlify-mcp.netlify.app/mcp"),
  account("cloudflare", "Cloudflare", t("DNS, Workers et réglages de tes domaines."), DEV, "https://mcp.cloudflare.com/mcp"),
  account("supabase", "Supabase", t("Tes bases de données et leurs tables."), DEV, "https://mcp.supabase.com/mcp"),
  account("neon", "Neon", t("Tes bases Postgres sans serveur."), DEV, "https://mcp.neon.tech/mcp"),
  account("buildkite", "Buildkite", t("Tes pipelines et leurs erreurs."), DEV, "https://mcp.buildkite.com/mcp"),
  account("semgrep", "Semgrep", t("Cherche des failles dans du code."), DEV, "https://mcp.semgrep.ai/mcp"),
  account("globalping", "Globalping", t("Teste un site depuis le monde entier."), DEV, "https://mcp.globalping.dev/mcp"),
  {
    id: "context7",
    name: "Context7",
    tagline: t("La documentation à jour des bibliothèques de code."),
    category: DEV,
    transport: "http",
    url: "https://mcp.context7.com/mcp",
    readOnly: true,
  },
  {
    id: "deepwiki",
    name: "DeepWiki",
    tagline: t("Pose des questions sur n’importe quel dépôt GitHub public."),
    category: DEV,
    transport: "http",
    url: "https://mcp.deepwiki.com/mcp",
    readOnly: true,
  },
  {
    id: "microsoft-learn",
    name: "Microsoft Learn",
    tagline: t("Cherche dans la documentation officielle de Microsoft."),
    category: DEV,
    transport: "http",
    url: "https://learn.microsoft.com/api/mcp",
    readOnly: true,
  },
  {
    id: "datagouv",
    name: "data.gouv.fr",
    tagline: t("Les données publiques françaises : chercher, ouvrir, comparer."),
    category: KNOWLEDGE,
    transport: "http",
    url: "https://mcp.data.gouv.fr/mcp",
    readOnly: true,
  },
  {
    id: "exa",
    name: "Exa",
    tagline: t("Une recherche web faite pour les IA."),
    category: KNOWLEDGE,
    transport: "http",
    url: "https://mcp.exa.ai/mcp",
    readOnly: true,
  },
  {
    id: "brave-search",
    name: "Brave Search",
    tagline: t("Une recherche web, d’actualités et d’images."),
    category: KNOWLEDGE,
    transport: "stdio",
    command: "npx",
    args: ["-y", "@brave/brave-search-mcp-server@2"],
    env: { BRAVE_API_KEY: "{token}" },
    fields: token(t("Clé d’API"), t("BSA…")),
    help: { text: t("Obtenir une clé Brave"), url: "https://api-dashboard.search.brave.com" },
  },
  {
    id: "huggingface",
    name: "Hugging Face",
    tagline: t("Trouve des modèles, des jeux de données et des articles d’IA."),
    category: KNOWLEDGE,
    transport: "http",
    url: "https://huggingface.co/mcp",
  },
  {
    id: "coingecko",
    name: "CoinGecko",
    tagline: t("Le cours des cryptomonnaies."),
    category: KNOWLEDGE,
    transport: "http",
    url: "https://mcp.api.coingecko.com/mcp",
    readOnly: true,
  },
  account("zapier", "Zapier", t("Des milliers d’applications, par tes actions Zapier."), AUTOMATION, "https://mcp.zapier.com/api/mcp/mcp"),
  account("make", "Make", t("Lance tes scénarios Make."), AUTOMATION, "https://mcp.make.com"),
  {
    id: "servers",
    name: t("Mes serveurs"),
    tagline: t("Tes machines, en SSH ou par Tailscale : état, journaux, commandes. Chaque commande te demande."),
    category: MINE,
    transport: "ssh",
  },
  {
    id: "den",
    name: "Den",
    tagline: t("La mémoire de tes Poks : des notes qu'ils écrivent et relisent seuls. Tourne sur ton serveur."),
    category: MINE,
    transport: "http",
    url: "{address}/mcp",
    headers: { Authorization: "Bearer {token}" },
    fields: [
      { key: "address", label: t("Adresse de ton Den"), placeholder: "http://127.0.0.1:7777" },
      { key: "token", label: t("Jeton"), secret: true },
    ],
    help: { text: t("Installer Pokko Den"), url: "https://github.com/open-pokko/den" },
    autoTools: ["remember"],
  },
  {
    id: "files",
    name: t("Fichiers"),
    tagline: t("Laisse un Pok lire et ranger les fichiers d’un dossier de ton serveur."),
    category: MINE,
    transport: "stdio",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-filesystem@2", "{folder}"],
    fields: [{ key: "folder", label: t("Dossier autorisé (chemin complet)"), placeholder: "/home/moi/Documents/notes" }],
  },
];
