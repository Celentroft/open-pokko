import { t } from "@/lib/i18n";
// La marketplace : des serveurs MCP prêts à brancher. Ajouter un connecteur = ajouter une fiche ici.
// `{token}` dans une adresse, un en-tête ou une variable est remplacé par ce que l'utilisateur saisit.

export type Connector = {
  id: string;
  name: string;
  tagline: string;
  category: string;
  transport: "http" | "stdio" | "oauth";
  url?: string;
  headers?: Record<string, string>;
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  fields?: { key: string; label: string; placeholder?: string; secret?: boolean }[];
  help?: { text: string; url: string };
  // Ne fait que lire des données publiques : ses outils s'utilisent sans validation.
  readOnly?: boolean;
  // Outils d'écriture qui s'utilisent sans demander (la mémoire d'un Pok doit grandir toute seule).
  autoTools?: string[];
};

const token = (label: string, placeholder: string) => [{ key: "token", label, placeholder, secret: true }];

export const CATALOG: Connector[] = [
  {
    id: "google-calendar",
    name: "Google Agenda",
    tagline: t("Ton agenda : voir, créer et déplacer des événements."),
    category: t("Avec ton compte Google"),
    transport: "oauth",
  },
  {
    id: "gmail",
    name: "Gmail",
    tagline: t("Chercher et lire tes mails."),
    category: t("Avec ton compte Google"),
    transport: "oauth",
  },
  {
    id: "google-drive",
    name: "Google Drive",
    tagline: t("Retrouver et lire tes fichiers."),
    category: t("Avec ton compte Google"),
    transport: "oauth",
  },
  {
    id: "deepwiki",
    name: "DeepWiki",
    tagline: t("Pose des questions sur n’importe quel dépôt GitHub public."),
    category: t("Sans clé"),
    transport: "http",
    url: "https://mcp.deepwiki.com/mcp",
    readOnly: true,
  },
  {
    id: "context7",
    name: "Context7",
    tagline: t("La documentation à jour des bibliothèques de code."),
    category: t("Sans clé"),
    transport: "http",
    url: "https://mcp.context7.com/mcp",
    readOnly: true,
  },
  {
    id: "microsoft-learn",
    name: "Microsoft Learn",
    tagline: t("Cherche dans la documentation officielle de Microsoft."),
    category: t("Sans clé"),
    transport: "http",
    url: "https://learn.microsoft.com/api/mcp",
    readOnly: true,
  },
  {
    id: "huggingface",
    name: "Hugging Face",
    tagline: t("Trouve des modèles, des jeux de données et des articles d’IA."),
    category: t("Sans clé"),
    transport: "http",
    url: "https://huggingface.co/mcp",
  },
  {
    id: "github",
    name: "GitHub",
    tagline: t("Tes dépôts, tickets et pull requests."),
    category: t("Avec une clé"),
    transport: "http",
    url: "https://api.githubcopilot.com/mcp/",
    headers: { Authorization: "Bearer {token}" },
    fields: token(t("Token d’accès personnel"), t("github_pat_…")),
    help: { text: t("Créer un token sur GitHub"), url: "https://github.com/settings/personal-access-tokens/new" },
  },
  {
    id: "notion",
    name: "Notion",
    tagline: t("Lis et écris dans tes pages Notion."),
    category: t("Avec une clé"),
    transport: "stdio",
    command: "npx",
    args: ["-y", "@notionhq/notion-mcp-server@2"],
    env: { NOTION_TOKEN: "{token}" },
    fields: token(t("Secret de l’intégration"), t("ntn_…")),
    help: { text: t("Créer une intégration Notion"), url: "https://www.notion.so/profile/integrations" },
  },
  {
    id: "linear",
    name: "Linear",
    tagline: t("Tes tickets et projets Linear."),
    category: t("Avec une clé"),
    transport: "http",
    url: "https://mcp.linear.app/mcp",
    headers: { Authorization: "Bearer {token}" },
    fields: token(t("Clé d’API"), t("lin_api_…")),
    help: { text: t("Créer une clé Linear"), url: "https://linear.app/settings/account/security" },
  },
  {
    id: "brave-search",
    name: "Brave Search",
    tagline: t("Une recherche web, d’actualités et d’images."),
    category: t("Avec une clé"),
    transport: "stdio",
    command: "npx",
    args: ["-y", "@brave/brave-search-mcp-server@2"],
    env: { BRAVE_API_KEY: "{token}" },
    fields: token(t("Clé d’API"), t("BSA…")),
    help: { text: t("Obtenir une clé Brave"), url: "https://api-dashboard.search.brave.com" },
  },
  {
    id: "den",
    name: "Den",
    tagline: t("La mémoire de tes Poks : des notes qu'ils écrivent et relisent seuls. Tourne sur ton serveur."),
    category: t("Sur ton serveur"),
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
    name: "Fichiers",
    tagline: t("Laisse un Pok lire et ranger les fichiers d’un dossier de ton serveur."),
    category: t("Sur ton serveur"),
    transport: "stdio",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-filesystem@2", "{folder}"],
    fields: [{ key: "folder", label: t("Dossier autorisé (chemin complet)"), placeholder: "/home/moi/Documents/notes" }],
  },
];
