import { t } from "@/lib/i18n";
// Banque d'apparence des agents, dessinée en SVG (viewBox 40×40).
// Partagée par l'app (components/agents/agent-avatar.jsx) et l'avatar Discord (lib/server/discord.js) :
// chaque fonction renvoie du balisage SVG sous forme de texte.

export const SHAPES = ["pebble", "squircle", "square", "circle", "hexagon", "leaf"];
export const SHAPE_NAMES = { pebble: t("Galet"), squircle: t("Arrondi"), square: t("Carré"), circle: t("Rond"), hexagon: t("Hexagone"), leaf: t("Feuille") };

export const EYES = ["capsules", "dots", "round", "sleepy", "visor", "pixel", "cyclops", "wink"];
export const EYES_NAMES = {
  capsules: t("Gélules"),
  dots: t("Points"),
  round: t("Grands yeux"),
  sleepy: t("Paisibles"),
  visor: t("Visière"),
  pixel: "Pixels",
  cyclops: t("Cyclope"),
  wink: t("Clin d’œil"),
};

export const MOUTHS = ["none", "smile", "grin", "flat", "o", "cat", "smirk"];
export const MOUTH_NAMES = { none: t("Aucune"), smile: t("Sourire"), grin: t("Rieur"), flat: t("Neutre"), o: t("Surpris"), cat: t("Chat"), smirk: t("Narquois") };

export const ACCESSORIES = ["none", "glasses", "antenna", "cap", "headphones", "crown", "halo", "horns", "bow", "monocle", "mustache", "headband", "beanie", "scarf"];
export const ACCESSORY_NAMES = {
  none: t("Aucun"),
  glasses: t("Lunettes"),
  antenna: t("Antenne"),
  cap: t("Casquette"),
  headphones: t("Casque audio"),
  crown: t("Couronne"),
  halo: t("Auréole"),
  horns: t("Cornes"),
  bow: t("Nœud"),
  monocle: t("Monocle"),
  mustache: t("Moustache"),
  headband: t("Bandeau"),
  beanie: t("Bonnet"),
  scarf: t("Écharpe"),
};

export const PATTERNS = ["plain", "gradient", "duo", "stripes", "dots", "glow"];
export const PATTERN_NAMES = { plain: t("Uni"), gradient: t("Dégradé"), duo: t("Bicolore"), stripes: t("Rayures"), dots: t("Pois"), glow: t("Halo") };

const RADIUS = { squircle: 13, square: 7, circle: 20 };
const GOLD = "#F2C94C";

// Contour de la forme, pour le découpage (clipPath).
export function shapeOutline(shape) {
  // Le galet à pousse, comme Pip.
  if (shape === "pebble") return '<path d="M20 6c11.5 0 19 7.5 19 17.5S31.5 39.5 20 39.5 1 33.500 1 23.500 8.500 6 20 6z"/><path d="M20 6.500c0-4 2.500-6 6-6-.5 4-2.500 6-6 6z"/>';
  if (shape === "hexagon") return '<path d="M20 1.5 36.5 11v18L20 38.5 3.5 29V11z"/>';
  if (shape === "leaf") return '<path d="M15 0h25v25a15 15 0 0 1-15 15H0V15A15 15 0 0 1 15 0z"/>';
  return `<rect width="40" height="40" rx="${RADIUS[shape] ?? RADIUS.squircle}"/>`;
}

// Motif posé sur la couleur de fond. `uid` : préfixe des identifiants (dégradés, motifs).
export function patternLayer(pattern, uid = "p") {
  switch (pattern) {
    case "gradient":
      return `<defs><linearGradient id="${uid}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.32"/><stop offset="1" stop-color="#000" stop-opacity="0.18"/></linearGradient></defs><rect width="40" height="40" fill="url(#${uid}g)"/>`;
    case "duo":
      return '<path d="M40 6V40H6z" fill="#000" opacity="0.16"/>';
    case "stripes":
      return `<g stroke="#fff" stroke-width="3" opacity="0.13">${[-30, -20, -10, 0, 10, 20, 30, 40].map((x) => `<path d="M${x} 40 ${x + 40} 0"/>`).join("")}</g>`;
    case "dots":
      return `<g fill="#fff" opacity="0.16">${[4, 13, 22, 31].flatMap((y, row) => [4, 13, 22, 31, 40].map((x) => `<circle cx="${x - (row % 2) * 4.5}" cy="${y + 2}" r="1.5"/>`)).join("")}</g>`;
    case "glow":
      return `<defs><radialGradient id="${uid}r" cx="0.25" cy="0.15" r="0.9"><stop offset="0" stop-color="#fff" stop-opacity="0.38"/><stop offset="0.6" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><rect width="40" height="40" fill="url(#${uid}r)"/>`;
    default:
      return "";
  }
}

// Yeux au repos, sans couleur : le parent leur donne `fill` (et l'animation selon l'humeur).
export function eyeShapes(style) {
  switch (style) {
    case "dots":
      return '<circle cx="14.25" cy="19" r="2.6"/><circle cx="25.75" cy="19" r="2.6"/>';
    case "round":
      return '<circle cx="14" cy="19" r="3.9"/><circle cx="26" cy="19" r="3.9"/>';
    case "sleepy":
      return '<rect x="11" y="18" width="6.5" height="3.2" rx="1.6"/><rect x="22.5" y="18" width="6.5" height="3.2" rx="1.6"/>';
    case "visor":
      return '<rect x="9.5" y="15.5" width="21" height="6.5" rx="3.25"/>';
    case "pixel":
      return '<rect x="11.5" y="15.5" width="5.5" height="6.5" rx="0.8"/><rect x="23" y="15.5" width="5.5" height="6.5" rx="0.8"/>';
    case "cyclops":
      return '<circle cx="20" cy="19" r="4.6"/>';
    case "wink":
      return '<rect x="12" y="14" width="4.5" height="10" rx="2.25"/><rect x="22.5" y="18" width="6.5" height="3.2" rx="1.6"/>';
    default:
      return '<rect x="12" y="14" width="4.5" height="10" rx="2.25"/><rect x="23.5" y="14" width="4.5" height="10" rx="2.25"/>';
  }
}

export function mouthShape(mouth, ink) {
  const line = `fill="none" stroke="${ink}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"`;
  switch (mouth) {
    case "smile":
      return `<path d="M16 28.2q4 3.4 8 0" ${line}/>`;
    case "grin":
      return `<path d="M14.8 27.6h10.4q-1 5-5.2 5t-5.2-5z" fill="${ink}"/>`;
    case "flat":
      return `<path d="M17 29.4h6" ${line}/>`;
    case "o":
      return `<circle cx="20" cy="29.6" r="1.9" fill="${ink}"/>`;
    case "cat":
      return `<path d="M15.6 28.4q2.2 2.2 4.4 0q2.2 2.2 4.4 0" ${line}/>`;
    case "smirk":
      return `<path d="M17 30q4 .6 6.6-2.2" ${line}/>`;
    default:
      return "";
  }
}

// Accessoire en trois couches : `inside` (découpé par la forme, derrière les yeux),
// `above` (au-dessus de la tête, non découpé) et `front` (devant les yeux).
export function accessoryLayers(kind, ink) {
  const empty = { inside: "", above: "", front: "" };
  switch (kind) {
    case "glasses":
      return { ...empty, front: `<g fill="none" stroke="${ink}" stroke-width="1.6" opacity="0.9"><rect x="9" y="12.5" width="10.5" height="13" rx="4"/><rect x="20.5" y="12.5" width="10.5" height="13" rx="4"/><path d="M19.5 17.5h1"/></g>` };
    case "antenna":
      return { ...empty, above: `<path d="M20 9.5V5.5" stroke="${ink}" stroke-width="1.8" stroke-linecap="round" opacity="0.85"/><circle cx="20" cy="4.5" r="2.4" fill="${ink}" opacity="0.85"/>` };
    case "cap":
      return { ...empty, inside: '<path d="M0 11.5C3 4.5 10 1 20 1s17 3.5 20 10.5z" fill="#000" opacity="0.28"/><rect x="20" y="9.5" width="20" height="3" rx="1.5" fill="#000" opacity="0.38"/>' };
    case "headphones":
      return {
        ...empty,
        front: `<path d="M6 21a14 14 0 0 1 28 0" fill="none" stroke="${ink}" stroke-width="2" opacity="0.85"/><rect x="3" y="18" width="5.5" height="10" rx="2.5" fill="${ink}" opacity="0.9"/><rect x="31.5" y="18" width="5.5" height="10" rx="2.5" fill="${ink}" opacity="0.9"/>`,
      };
    case "crown":
      return { ...empty, above: `<path d="M11.5 10.5 10 3l5 4 5-5.5 5 5.5 5-4-1.5 7.5z" fill="${GOLD}" stroke="${ink}" stroke-width="0.9" stroke-linejoin="round"/>` };
    case "halo":
      return { ...empty, above: `<ellipse cx="20" cy="4" rx="8.5" ry="2.4" fill="none" stroke="${GOLD}" stroke-width="2"/>` };
    case "horns":
      return { ...empty, above: `<path d="M7.5 10.5 9.5 2l5 6.5zM32.5 10.5 30.5 2l-5 6.5z" fill="${ink}" opacity="0.8" stroke-linejoin="round"/>` };
    case "bow":
      return { ...empty, above: `<g fill="${ink}" opacity="0.88"><path d="M31 7.5 25.5 3.8v7.4zM31 7.5l5.5-3.7v7.4z"/><circle cx="31" cy="7.5" r="1.7"/></g>` };
    case "monocle":
      return { ...empty, front: `<g fill="none" stroke="${ink}" stroke-width="1.5" opacity="0.9"><circle cx="25.75" cy="19" r="5.6"/><path d="M31.2 20.5q1.6 6-1.4 11"/></g>` };
    case "mustache":
      return { ...empty, front: `<path d="M20 27.6c-1.8-2.3-5.6-2.3-7.3.3 2.6-.3 4.8.5 7.3 1.4 2.5-.9 4.7-1.7 7.3-1.4-1.7-2.6-5.5-2.6-7.3-.3z" fill="${ink}"/>` };
    case "headband":
      return { ...empty, inside: '<rect y="8" width="40" height="3.6" fill="#000" opacity="0.3"/><path d="M33 9.8l5-3.4v6.8z" fill="#000" opacity="0.3"/>' };
    case "beanie":
      return {
        ...empty,
        inside: '<path d="M0 12.5C2 4 10 0 20 0s18 4 20 12.5z" fill="#000" opacity="0.26"/><rect y="9.5" width="40" height="3.5" fill="#000" opacity="0.36"/>',
        above: `<circle cx="20" cy="2.2" r="2.4" fill="${ink}" opacity="0.8"/>`,
      };
    case "scarf":
      return { ...empty, inside: '<rect y="33" width="40" height="7" fill="#000" opacity="0.3"/><rect x="25" y="33" width="5" height="7" fill="#000" opacity="0.18"/>' };
    default:
      return empty;
  }
}

// Visage complet au repos (forme découpée, fond, motif, yeux, bouche, accessoire) dans le repère 40×40.
export function faceMarkup(config, ink, uid = "f") {
  const acc = accessoryLayers(config.accessory, ink);
  return `<clipPath id="${uid}c">${shapeOutline(config.shape)}</clipPath><g clip-path="url(#${uid}c)"><rect width="40" height="40" fill="${config.color}"/>${patternLayer(config.pattern, uid)}${acc.inside}</g>${acc.above}<g fill="${ink}">${eyeShapes(config.eyes)}</g>${mouthShape(config.mouth, ink)}${acc.front}`;
}

// Avatar complet au repos, en texte (Discord, exports). `full` : fond plein cadre, visage réduit
// pour rester entier une fois découpé en rond par Discord.
export function avatarMarkup(config, ink, { full = false, size = 512, uid = "a" }: { full?: any; size?: any; uid?: any } = {}) {
  const acc = accessoryLayers(config.accessory, ink);
  if (full) {
    const face = `${acc.above}<g fill="${ink}">${eyeShapes(config.eyes)}</g>${mouthShape(config.mouth, ink)}${acc.front}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 40 40"><rect width="40" height="40" fill="${config.color}"/>${patternLayer(config.pattern, uid)}<g transform="translate(2 2.5) scale(0.9)">${acc.inside}${face}</g></svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 40 40">${faceMarkup(config, ink, uid)}</svg>`;
}

// ── Bannières (profil Discord, 5:2) ──────────────────────
// Repère 100×40. Sans texte : Discord affiche le nom juste en dessous.

export const BANNERS = ["portrait", "crowd", "horizon", "waves", "grid", "calm"];
export const BANNER_NAMES = { portrait: "Portrait", crowd: t("Foule"), horizon: "Horizon", waves: t("Ondes"), grid: t("Grille"), calm: t("Sobre") };

const face = (config, ink, uid, x, y, scale, extra = "") =>
  `<g transform="translate(${x} ${y}) scale(${scale})" ${extra}>${faceMarkup(config, ink, uid)}</g>`;

export function bannerMarkup(config, ink, { width = 960, uid = "b" }: { width?: any; uid?: any } = {}) {
  const c = config.color;
  const shade = (id, a, b, vertical = false) =>
    `<linearGradient id="${uid}${id}" x1="0" y1="0" x2="${vertical ? 0 : 1}" y2="${vertical ? 1 : 0}"><stop offset="0" stop-color="${a[0]}" stop-opacity="${a[1]}"/><stop offset="1" stop-color="${b[0]}" stop-opacity="${b[1]}"/></linearGradient>`;
  let body;
  switch (config.banner) {
    case "crowd": {
      // L'équipe : la tête de l'agent répétée en fond, lui au premier plan.
      const tiles = [];
      for (let row = 0; row < 4; row++)
        for (let col = 0; col < 9; col++) tiles.push(face(config, ink, `${uid}t${row}_${col}`, col * 12 - (row % 2) * 6 + 1, row * 11 - 3, 0.24, 'opacity="0.28"'));
      body = `<rect width="100" height="40" fill="${c}"/><rect width="100" height="40" fill="#000" opacity="0.22"/>${tiles.join("")}<defs>${shade("v", ["#000", 0], ["#000", 0.35], true)}</defs><rect width="100" height="40" fill="url(#${uid}v)"/>${face(config, ink, `${uid}m`, 38, 6, 0.6)}`;
      break;
    }
    case "horizon": {
      // Le visage se lève comme un soleil derrière l'horizon.
      body = `<defs>${shade("s", ["#fff", 0.28], ["#000", 0.3], true)}<clipPath id="${uid}h"><rect width="100" height="30"/></clipPath></defs><rect width="100" height="40" fill="${c}"/><rect width="100" height="40" fill="url(#${uid}s)"/><circle cx="50" cy="30" r="22" fill="#fff" opacity="0.08"/><circle cx="50" cy="30" r="15" fill="#fff" opacity="0.08"/><g clip-path="url(#${uid}h)">${face(config, ink, `${uid}m`, 36, 9, 0.7)}</g><rect y="30" width="100" height="10" fill="#000" opacity="0.28"/><g stroke="#fff" stroke-linecap="round"><path d="M0 30h100" stroke-width="0.6" opacity="0.5"/><path d="M14 33.5h72" stroke-width="0.5" opacity="0.25"/><path d="M28 37h44" stroke-width="0.5" opacity="0.15"/></g>`;
      break;
    }
    case "waves": {
      // Ondes de surveillance qui partent de l'agent.
      const rings = [9, 15, 22, 30, 39, 49, 60].map((r, i) => `<circle cx="80" cy="20" r="${r}" fill="none" stroke="${ink}" stroke-width="0.6" opacity="${0.22 - i * 0.025}"/>`).join("");
      body = `<defs>${shade("w", ["#000", 0.2], ["#fff", 0.1])}</defs><rect width="100" height="40" fill="${c}"/><rect width="100" height="40" fill="url(#${uid}w)"/>${rings}${face(config, ink, `${uid}m`, 67, 7, 0.65)}`;
      break;
    }
    case "grid": {
      // Écran de contrôle : quadrillage, courbe de prix et lueur.
      const lines = [];
      for (let x = 5; x < 100; x += 5) lines.push(`<path d="M${x} 0v40"/>`);
      for (let y = 5; y < 40; y += 5) lines.push(`<path d="M0 ${y}h100"/>`);
      body = `<defs><radialGradient id="${uid}g" cx="0.5" cy="0.5" r="0.6"><stop offset="0" stop-color="${c}" stop-opacity="0.9"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient></defs><rect width="100" height="40" fill="#14161A"/><rect width="100" height="40" fill="url(#${uid}g)" opacity="0.55"/><g stroke="#fff" stroke-width="0.15" opacity="0.14">${lines.join("")}</g><path d="M0 31 9 28l7 2 8-6 7 3 9-9 8 4 8-7 9 5 8-8 9 3 9-6 9 2" fill="none" stroke="${c}" stroke-width="0.8" stroke-linejoin="round" opacity="0.9"/>${face(config, ink, `${uid}m`, 41, 11, 0.45)}`;
      break;
    }
    case "calm": {
      body = `<defs>${shade("q", ["#fff", 0.14], ["#000", 0.14])}</defs><rect width="100" height="40" fill="${c}"/><rect width="100" height="40" fill="url(#${uid}q)"/>${[0, 40, 80].map((x, i) => `<g transform="translate(${x} 0)" opacity="0.7">${patternLayer(config.pattern, `${uid}p${i}`)}</g>`).join("")}${face(config, ink, `${uid}m`, 82, 23, 0.3)}`;
      break;
    }
    default: {
      // Portrait : grand visage à droite, lumière en diagonale.
      body = `<defs>${shade("d", ["#fff", 0.2], ["#000", 0.25])}</defs><rect width="100" height="40" fill="${c}"/><rect width="100" height="40" fill="url(#${uid}d)"/><path d="M38 0h14L30 40H16z" fill="#fff" opacity="0.07"/><path d="M56 0h6L40 40h-6z" fill="#fff" opacity="0.06"/><ellipse cx="78" cy="38.5" rx="15" ry="2.2" fill="#000" opacity="0.18"/>${face(config, ink, `${uid}m`, 61, 3.5, 0.84)}`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${Math.round(width * 0.4)}" viewBox="0 0 100 40" preserveAspectRatio="xMidYMid slice">${body}</svg>`;
}
