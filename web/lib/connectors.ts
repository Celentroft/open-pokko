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
    tagline: "Ton agenda : voir, créer et déplacer des événements.",
    category: "Avec ton compte Google",
    transport: "oauth",
  },
  {
    id: "gmail",
    name: "Gmail",
    tagline: "Chercher et lire tes mails.",
    category: "Avec ton compte Google",
    transport: "oauth",
  },
  {
    id: "google-drive",
    name: "Google Drive",
    tagline: "Retrouver et lire tes fichiers.",
    category: "Avec ton compte Google",
    transport: "oauth",
  },
  {
    id: "deepwiki",
    name: "DeepWiki",
    tagline: "Pose des questions sur n’importe quel dépôt GitHub public.",
    category: "Sans clé",
    transport: "http",
    url: "https://mcp.deepwiki.com/mcp",
    readOnly: true,
  },
  {
    id: "context7",
    name: "Context7",
    tagline: "La documentation à jour des bibliothèques de code.",
    category: "Sans clé",
    transport: "http",
    url: "https://mcp.context7.com/mcp",
    readOnly: true,
  },
  {
    id: "microsoft-learn",
    name: "Microsoft Learn",
    tagline: "Cherche dans la documentation officielle de Microsoft.",
    category: "Sans clé",
    transport: "http",
    url: "https://learn.microsoft.com/api/mcp",
    readOnly: true,
  },
  {
    id: "huggingface",
    name: "Hugging Face",
    tagline: "Trouve des modèles, des jeux de données et des articles d’IA.",
    category: "Sans clé",
    transport: "http",
    url: "https://huggingface.co/mcp",
  },
  {
    id: "github",
    name: "GitHub",
    tagline: "Tes dépôts, tickets et pull requests.",
    category: "Avec une clé",
    transport: "http",
    url: "https://api.githubcopilot.com/mcp/",
    headers: { Authorization: "Bearer {token}" },
    fields: token("Token d’accès personnel", "github_pat_…"),
    help: { text: "Créer un token sur GitHub", url: "https://github.com/settings/personal-access-tokens/new" },
  },
  {
    id: "notion",
    name: "Notion",
    tagline: "Lis et écris dans tes pages Notion.",
    category: "Avec une clé",
    transport: "stdio",
    command: "npx",
    args: ["-y", "@notionhq/notion-mcp-server@2"],
    env: { NOTION_TOKEN: "{token}" },
    fields: token("Secret de l’intégration", "ntn_…"),
    help: { text: "Créer une intégration Notion", url: "https://www.notion.so/profile/integrations" },
  },
  {
    id: "linear",
    name: "Linear",
    tagline: "Tes tickets et projets Linear.",
    category: "Avec une clé",
    transport: "http",
    url: "https://mcp.linear.app/mcp",
    headers: { Authorization: "Bearer {token}" },
    fields: token("Clé d’API", "lin_api_…"),
    help: { text: "Créer une clé Linear", url: "https://linear.app/settings/account/security" },
  },
  {
    id: "brave-search",
    name: "Brave Search",
    tagline: "Une recherche web, d’actualités et d’images.",
    category: "Avec une clé",
    transport: "stdio",
    command: "npx",
    args: ["-y", "@brave/brave-search-mcp-server@2"],
    env: { BRAVE_API_KEY: "{token}" },
    fields: token("Clé d’API", "BSA…"),
    help: { text: "Obtenir une clé Brave", url: "https://api-dashboard.search.brave.com" },
  },
  {
    id: "den",
    name: "Den",
    tagline: "La mémoire de tes Poks : des notes qu'ils écrivent et relisent seuls. Tourne sur ton serveur.",
    category: "Sur ton serveur",
    transport: "http",
    url: "{address}/mcp",
    headers: { Authorization: "Bearer {token}" },
    fields: [
      { key: "address", label: "Adresse de ton Den", placeholder: "http://127.0.0.1:7777" },
      { key: "token", label: "Jeton", secret: true },
    ],
    help: { text: "Installer Pokko Den", url: "https://github.com/open-pokko/den" },
    autoTools: ["remember"],
  },
  {
    id: "files",
    name: "Fichiers",
    tagline: "Laisse un Pok lire et ranger les fichiers d’un dossier de ton serveur.",
    category: "Sur ton serveur",
    transport: "stdio",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-filesystem@2", "{folder}"],
    fields: [{ key: "folder", label: "Dossier autorisé (chemin complet)", placeholder: "/home/moi/Documents/notes" }],
  },
];
