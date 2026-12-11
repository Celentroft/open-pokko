import { t } from "@/lib/i18n";
// Badges de profil, façon glyphes plats et colorés (même style que l'icône Staff).
// auto : gagné tout seul (calculé côté serveur) ; manual : décerné par un admin (clic droit, Utilisateurs).
// art : contenu SVG dans une viewBox 24×24, ou image (chemin dans /public).

const g = (color, body) => ({ color, svg: body.replaceAll(`"C"`, `"${color}"`) });

export const BADGES = {
  admin: {
    label: t("Admin"),
    description: t("Administre cette instance de Open-Pokko."),
    kind: "role",
    image: "/badges/staff.png",
  },
  founder: {
    label: t("Fondateur"),
    description: t("Premier compte créé sur l’instance."),
    kind: "auto",
    art: g("#F0B232", `<path fill="C" d="M3 8.5 7.5 12 12 5l4.5 7L21 8.5 19.3 18H4.7z"/><rect x="4.7" y="19" width="14.6" height="2.4" rx="1.2" fill="C"/>`),
  },
  pioneer: {
    label: t("Pionnier"),
    description: t("Parmi les dix premiers comptes de l’instance."),
    kind: "auto",
    art: g("#3BA55C", `<rect x="4" y="3" width="2.6" height="19" rx="1.3" fill="C"/><path fill="C" d="M6.6 4h12.2l-2.9 4.2 2.9 4.3H6.6z"/>`),
  },
  builder: {
    label: t("Bâtisseur"),
    description: t("A créé au moins trois Poks."),
    kind: "auto",
    art: g("#E67E22", `<rect x="3" y="13" width="8.4" height="8" rx="1.6" fill="C"/><rect x="12.6" y="13" width="8.4" height="8" rx="1.6" fill="C"/><rect x="7.8" y="3.5" width="8.4" height="8" rx="1.6" fill="C"/>`),
  },
  squad: {
    label: t("Escouade"),
    description: t("Dirige une équipe d’au moins cinq Poks."),
    kind: "auto",
    art: g("#1ABC9C", `<circle cx="12" cy="7" r="3.4" fill="C"/><path fill="C" d="M5.5 20a6.5 6.5 0 0 1 13 0z"/><circle cx="4.6" cy="9.5" r="2.4" fill="C" opacity=".7"/><circle cx="19.4" cy="9.5" r="2.4" fill="C" opacity=".7"/><path fill="C" opacity=".7" d="M.5 19a4.2 4.2 0 0 1 5.6-4L5 19zM23.5 19a4.2 4.2 0 0 0-5.6-4L19 19z"/>`),
  },
  conductor: {
    label: t("Chef d’orchestre"),
    description: t("A un Pok Leader dans son équipe."),
    kind: "auto",
    art: g("#F47B67", `<path fill="C" d="m12 2.5 2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17l-5.7 3 1.1-6.3L2.8 9.2l6.4-.9z"/>`),
  },
  discordian: {
    label: t("Discordien"),
    description: t("Un de ses Poks parle sur Discord."),
    kind: "auto",
    art: g("#5865F2", `<path fill="C" d="M5 4h14a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-6l-5 4v-4H5a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z"/><circle cx="8.5" cy="11" r="1.7" fill="#fff"/><circle cx="15.5" cy="11" r="1.7" fill="#fff"/>`),
  },
  messenger: {
    label: t("Messager"),
    description: t("Un de ses Poks parle sur Telegram."),
    kind: "auto",
    art: g("#2AABEE", `<path fill="C" d="M21.6 3.2 2.4 10.6c-1 .4-.9 1.8.1 2.1l4.8 1.5 1.8 5.7c.3.9 1.4 1.1 2 .4l2.6-2.7 4.9 3.6c.8.6 1.9.1 2.1-.9l3-15.6c.2-1-.9-1.8-2.1-1.5zM9.4 14.4l8.4-7.3-6.6 8.6-.4 3z"/>`),
  },
  chatty: {
    label: t("Bavard"),
    description: t("Plus de 100 messages envoyés à ses Poks."),
    kind: "auto",
    art: g("#EB459E", `<path fill="C" d="M4 3h11a2.5 2.5 0 0 1 2.5 2.5v6A2.5 2.5 0 0 1 15 14H9l-4 3.2V14H4a2.5 2.5 0 0 1-2.5-2.5v-6A2.5 2.5 0 0 1 4 3z"/><path fill="C" opacity=".6" d="M19 8h1a2.5 2.5 0 0 1 2.5 2.5v6A2.5 2.5 0 0 1 20 19h-.5v2.8L16 19h-5a2.5 2.5 0 0 1-2-1h6a4 4 0 0 0 4-4z"/>`),
  },
  nightowl: {
    label: t("Oiseau de nuit"),
    description: t("A discuté avec un Pok entre minuit et 5 h."),
    kind: "auto",
    art: g("#9B84EE", `<path fill="C" d="M14.5 2.5a9.5 9.5 0 1 0 7 15.6A8 8 0 0 1 14.5 2.5z"/><circle cx="18.5" cy="5" r="1.2" fill="C"/><circle cx="21" cy="10" r=".9" fill="C"/>`),
  },
  powerhouse: {
    label: t("Centrale"),
    description: t("Ses Poks ont consommé plus d’un million de tokens."),
    kind: "auto",
    art: g("#FEE75C", `<path fill="C" d="M13.5 1.5 4 13.5h6.5L9.5 22.5 20 9.5h-6.6z"/>`),
  },
  veteran: {
    label: t("Vétéran"),
    description: t("Membre depuis plus de 90 jours."),
    kind: "auto",
    art: g("#C9A26B", `<path fill="C" d="M5 2h14v2.5c0 3-2.3 5.2-4.4 7.5 2.1 2.3 4.4 4.5 4.4 7.5V22H5v-2.5c0-3 2.3-5.2 4.4-7.5C7.3 9.7 5 7.5 5 4.5z"/><path fill="#fff" opacity=".5" d="M8 19.5c0-1.6 2.4-3.6 4-4.8 1.6 1.2 4 3.2 4 4.8zM8.5 6h7c-.6 1.3-2 2.6-3.5 4-1.5-1.4-2.9-2.7-3.5-4z"/>`),
  },
  vip: {
    label: t("VIP"),
    description: t("Invité de marque, décerné par un admin."),
    kind: "manual",
    art: g("#FAA61A", `<path fill="C" d="M3 5h18v4a3 3 0 0 0 0 6v4H3v-4a3 3 0 0 0 0-6z"/><path fill="#fff" d="m12 7.6 1.3 2.7 2.9.4-2.1 2 .5 2.9-2.6-1.4-2.6 1.4.5-2.9-2.1-2 2.9-.4z"/>`),
  },
  beta: {
    label: t("Bêta-testeur"),
    description: t("A testé les nouveautés avant tout le monde."),
    kind: "manual",
    art: g("#57F287", `<path fill="C" d="M8.5 2h7v2h-1v5.2l5.6 9.4c.9 1.5-.2 3.4-2 3.4H5.9c-1.8 0-2.9-1.9-2-3.4l5.6-9.4V4h-1z"/><path fill="#fff" opacity=".45" d="M7.5 15h9l2 3.4c.3.4 0 .9-.5.9H6c-.5 0-.8-.5-.5-.9z"/>`),
  },
  bughunter: {
    label: t("Chasseur de bugs"),
    description: t("A signalé des bugs qui ont été corrigés."),
    kind: "manual",
    art: g("#3BA55C", `<ellipse cx="12" cy="14" rx="5.5" ry="7" fill="C"/><circle cx="12" cy="6" r="3.2" fill="C"/><path stroke="C" stroke-width="2" stroke-linecap="round" d="M6.5 12H2.5M6.5 16.5l-3.5 2M6.5 9.5 3.5 7M17.5 12h4M17.5 16.5l3.5 2M17.5 9.5l3-2.5M10 3.5 8.5 1.5M14 3.5l1.5-2"/><path stroke="#fff" stroke-width="1.4" opacity=".5" d="M12 8.5V20.5"/>`),
  },
  supporter: {
    label: t("Soutien"),
    description: t("Soutient le projet Open-Pokko."),
    kind: "manual",
    art: g("#FF73FA", `<path fill="C" d="M12 21.2 3.6 13A5.4 5.4 0 0 1 12 6.1a5.4 5.4 0 0 1 8.4 6.9z"/>`),
  },
  og: {
    label: t("OG"),
    description: t("Là depuis les tout débuts."),
    kind: "manual",
    art: g("#FF7A1A", `<path fill="C" d="M12 1.5c.6 3.6 5.8 6.3 5.8 12.1a5.8 5.8 0 0 1-11.6 0c0-2.4 1.2-4.2 2.6-5.4-.1 2 .6 3.4 1.9 3.9C10 9.2 10.5 5 12 1.5z"/><path fill="#fff" opacity=".5" d="M12 21a2.9 2.9 0 0 1-2.9-2.9c0-2 2.1-3.1 2.9-5.1.8 2 2.9 3.1 2.9 5.1A2.9 2.9 0 0 1 12 21z"/>`),
  },
  artist: {
    label: t("Artiste"),
    description: t("A donné un style remarquable à ses Poks."),
    kind: "manual",
    art: g("#C27CF0", `<path fill="C" d="M12 2.5C6.5 2.5 2 6.6 2 11.6c0 5 4.2 9.9 9 9.9 1.6 0 2.3-1 2.3-2.1 0-1.4-1.3-1.8-1.3-3 0-.9.7-1.6 1.7-1.6H17c2.8 0 5-2.1 5-5C22 6 17.5 2.5 12 2.5z"/><circle cx="7" cy="11" r="1.6" fill="#fff"/><circle cx="10" cy="6.8" r="1.6" fill="#fff"/><circle cx="15" cy="6.8" r="1.6" fill="#fff"/>`),
  },
  legend: {
    label: t("Légende"),
    description: t("Une contribution hors du commun à l’instance."),
    kind: "manual",
    art: g("#F0B232", `<path fill="C" d="M6 2.5h12v2h3.5v2.2a4.5 4.5 0 0 1-4 4.5A6 6 0 0 1 13.2 15v3H16v3.5H8V18h2.8v-3a6 6 0 0 1-4.3-3.8 4.5 4.5 0 0 1-4-4.5V4.5H6zM4.5 6.5v.3c0 1 .7 2 1.6 2.3a8 8 0 0 1-.1-1v-1.6zm15 0H18v1.6c0 .4 0 .7-.1 1 .9-.3 1.6-1.2 1.6-2.3z"/>`),
  },
  sage: {
    label: t("Sage"),
    description: t("Toujours de bon conseil pour la communauté."),
    kind: "manual",
    art: g("#20B2AA", `<path fill="C" d="M12 4.5 1.5 9.5 12 14.5l8.5-4v5.5H22V9.5z"/><path fill="C" d="M5.5 12.6v4.1c0 1.8 3 3.3 6.5 3.3s6.5-1.5 6.5-3.3v-4.1L12 15.7z"/>`),
  },
};

export const BADGE_IDS = Object.keys(BADGES);
export const MANUAL_BADGES = BADGE_IDS.filter((id) => BADGES[id].kind === "manual");
export const sanitizeBadges = (list) => [...new Set((Array.isArray(list) ? list : []).filter((id) => MANUAL_BADGES.includes(id)))];
