import { t } from "@/lib/i18n";
// Banque d'apparence des Poks, dessinée en SVG (viewBox 40×40).
// Un Pok est un petit personnage : une forme pleine de sa couleur, deux yeux découpés
// dedans (on voit le fond à travers) qui regardent un peu de côté, et c'est tout.
// Partagée par l'app (components/agents/agent-avatar.tsx), l'avatar Discord (lib/server/discord.ts)
// et les PDF : chaque fonction renvoie du balisage SVG sous forme de texte.

export const SHAPES = ["pebble", "circle", "squircle", "bean", "drop", "cloud", "capsule", "dome", "hexagon", "star", "heart", "onigiri", "square", "leaf"];
export const SHAPE_NAMES = {
  pebble: t("Galet"),
  circle: t("Rond"),
  squircle: t("Arrondi"),
  bean: t("Haricot"),
  drop: t("Goutte"),
  cloud: t("Nuage"),
  capsule: t("Gélule"),
  dome: t("Dôme"),
  hexagon: t("Gemme"),
  star: t("Étoile"),
  heart: t("Cœur"),
  onigiri: t("Onigiri"),
  square: t("Carré"),
  leaf: t("Feuille"),
};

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

// Gardés pour les anciennes fiches : les personnages n'en affichent plus.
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

// ── Formes ───────────────────────────────────────────────
const f = (n) => +n.toFixed(2);

// Polygone aux coins arrondis (gemme, étoile, onigiri).
function roundedPoly(points, r) {
  const n = points.length;
  return (
    points
      .map(([x, y], i) => {
        const [px, py] = points[(i + n - 1) % n];
        const [nx, ny] = points[(i + 1) % n];
        const toward = (tx, ty) => {
          const len = Math.hypot(tx - x, ty - y);
          const k = Math.min(r, len / 2) / len;
          return `${f(x + (tx - x) * k)} ${f(y + (ty - y) * k)}`;
        };
        return `${i ? "L" : "M"}${toward(px, py)}Q${f(x)} ${f(y)} ${toward(nx, ny)}`;
      })
      .join("") + "Z"
  );
}
const ring = (count, cx, cy, radius, start = -90, inner = 0) =>
  Array.from({ length: count * (inner ? 2 : 1) }, (_, i) => {
    const a = ((start + (i * 360) / (count * (inner ? 2 : 1))) * Math.PI) / 180;
    const rr = inner && i % 2 ? inner : radius;
    return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr];
  });

// `d` : silhouette ; `eye` : centre du regard, posé en haut à droite pour une vue de trois-quarts.
export const BODIES = {
  pebble: { d: "M20 9c10 0 17 6.2 17 14.3S29.6 36.5 20 36.5 3 31.3 3 23.3 10 9 20 9zM20.6 9.4c-.5-3.3 1.4-5.8 5-6.3.2 3.4-1.7 5.8-5 6.3z", eye: [24.2, 20.2] },
  circle: { d: "M20 6a15 15 0 1 1 0 30 15 15 0 1 1 0-30z", eye: [24.4, 18.6] },
  squircle: { d: "M20 5.5c12 0 15 3 15 15s-3 15-15 15-15-3-15-15 3-15 15-15z", eye: [24.6, 18] },
  bean: { d: "M13.5 7.5c4.5 0 6.4 2.8 10 2.8 7 0 12.5 4.8 12.5 12.7 0 8-7.3 13.5-16 13.5S4 31 4 21.5C4 13.4 8 7.5 13.5 7.5z", eye: [24.4, 19.6] },
  drop: { d: "M20 3.5c5 7 15 13 15 21.5a15 15 0 0 1-30 0C5 16.5 15 10.5 20 3.5z", eye: [23.6, 23.4] },
  cloud: { d: "M10.5 34a7.2 7.2 0 0 1-2-14.1A9.6 9.6 0 0 1 20 10.2a9.4 9.4 0 0 1 12.4 8.8A7.6 7.6 0 0 1 30 34z", eye: [23.4, 24] },
  capsule: { d: "M4 21.5C4 15.1 9.1 10 15.5 10h9C30.9 10 36 15.1 36 21.5S30.9 33 24.5 33h-9C9.1 33 4 27.9 4 21.5z", eye: [25.4, 19.8] },
  dome: { d: "M5 33V21a15 15 0 0 1 30 0v12a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z", eye: [24.6, 18.6] },
  hexagon: { d: roundedPoly(ring(6, 20, 21, 16.5), 4), eye: [24.2, 19] },
  star: { d: roundedPoly(ring(5, 20, 22, 18, -90, 9.5), 2.6), eye: [21.6, 22] },
  heart: { d: "M20 36C9.5 29 3.5 23 3.5 15.5c0-5.2 3.9-9 8.7-9 3.4 0 6 1.9 7.8 4.8 1.8-2.9 4.4-4.8 7.8-4.8 4.8 0 8.7 3.8 8.7 9C36.5 23 30.5 29 20 36z", eye: [23.6, 17.6] },
  onigiri: { d: roundedPoly([[20, 4.5], [37, 34.5], [3, 34.5]], 7), eye: [22.6, 25] },
  square: { d: "M12 6h16a7 7 0 0 1 7 7v16a7 7 0 0 1-7 7H12a7 7 0 0 1-7-7V13a7 7 0 0 1 7-7z", eye: [24.8, 17.6] },
  leaf: { d: "M5.5 35C5 19.5 14.5 6.5 35 5c.9 20-11.2 30.6-29.5 30z", eye: [20.2, 22.6] },
};
export const bodyOf = (shape) => BODIES[shape] ?? BODIES.pebble;

// Rétrocompatibilité : contour de la forme (découpages).
export const shapeOutline = (shape) => `<path d="${bodyOf(shape).d}"/>`;

// ── Visage ───────────────────────────────────────────────
// Les traits sont des trous : noirs dans le masque, ils laissent voir le fond.
// Chaque œil porte la classe `pok-eye` (clignement) ; l'humeur peut remplacer le style.
const GAP = 3.6; // demi-écart entre les yeux

export function eyeMarkup(style, mood = "available") {
  const L = -GAP, R = GAP;
  const oval = (x, rx = 1.8, ry = 2.7) => `<ellipse class="pok-eye" cx="${x}" cy="0" rx="${rx}" ry="${ry}"/>`;
  const line = (x) => `<path d="M${x - 1.7} 0h3.4" fill="none" stroke-width="1.5" stroke-linecap="round"/>`;
  switch (mood) {
    case "offline":
      return line(L) + line(R);
    case "done":
      return [L, R].map((x) => `<path d="M${x - 1.8} .9q1.8-2.6 3.6 0" fill="none" stroke-width="1.5" stroke-linecap="round"/>`).join("");
    case "blocked":
      return `<path d="M${L - 1.9} -1.2l3.6 1.3v1.4q-1.8 1.4-3.6-.6z"/><path d="M${R + 1.9} -1.2l-3.6 1.3v1.4q1.8 1.4 3.6-.6z"/>`;
    case "waiting":
      return `<g class="pok-lids">${oval(L, 1.7, 1.25)}${oval(R, 1.7, 1.25)}</g>`;
  }
  switch (style) {
    case "dots":
      return oval(L, 1.75, 1.75) + oval(R, 1.75, 1.75);
    case "round":
      return oval(L - 0.4, 2.4, 2.4) + oval(R + 0.4, 2.4, 2.4);
    case "sleepy":
      return oval(L, 1.9, 1.05) + oval(R, 1.9, 1.05);
    case "visor":
      return `<rect class="pok-eye" x="${L - 2}" y="-1.3" width="${2 * R + 4}" height="2.6" rx="1.3"/>`;
    case "pixel":
      return [L, R].map((x) => `<rect class="pok-eye" x="${x - 1.4}" y="-1.6" width="2.8" height="3.2" rx=".5"/>`).join("");
    case "cyclops":
      return `<ellipse class="pok-eye" cx="0" cy="0" rx="2.6" ry="2.8"/>`;
    case "wink":
      return oval(L) + line(R);
    default:
      return oval(L) + oval(R);
  }
}

// Petite bouche sous les yeux, en creux aussi.
export function mouthMarkup(mouth) {
  const line = `fill="none" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"`;
  switch (mouth) {
    case "smile":
      return `<path d="M-1.6 4.4q1.6 1.5 3.2 0" ${line}/>`;
    case "grin":
      return `<path d="M-2 4h4q-.4 2.4-2 2.4T-2 4z"/>`;
    case "flat":
      return `<path d="M-1.2 5h2.4" ${line}/>`;
    case "o":
      return `<ellipse cx="0" cy="5.2" rx="1" ry="1.2"/>`;
    case "cat":
      return `<path d="M-2 4.4q1 1 2 0q1 1 2 0" ${line}/>`;
    case "smirk":
      return `<path d="M-1.4 5.2q1.8.4 3-1.2" ${line}/>`;
    default:
      return "";
  }
}

// Reflet doux optionnel (motifs « dégradé » et « halo ») ; les autres motifs restent unis.
export function shadeLayer(pattern, d, uid) {
  if (pattern !== "glow" && pattern !== "gradient") return "";
  return `<defs><radialGradient id="${uid}l" cx=".3" cy=".22" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".34"/><stop offset=".7" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><path d="${d}" fill="url(#${uid}l)"/>`;
}

// Le visage est tourné : un léger penché vers la droite donne la vue de trois-quarts.
export const faceTransform = (shape) => {
  const [x, y] = bodyOf(shape).eye;
  return `translate(${x} ${y}) rotate(-8)`;
};

// Personnage complet au repos, en texte (bannières, Discord, PDF).
export function faceMarkup(config, _ink?, uid = "f") {
  const body = bodyOf(config.shape);
  const holes = `<g transform="${faceTransform(config.shape)}" fill="#000" stroke="#000">${eyeMarkup(config.eyes)}${mouthMarkup(config.mouth)}</g>`;
  return `<mask id="${uid}m" maskUnits="userSpaceOnUse" x="-10" y="-10" width="60" height="60"><rect x="-10" y="-10" width="60" height="60" fill="#fff"/>${holes}</mask><g mask="url(#${uid}m)"><path d="${body.d}" fill="${config.color}"/>${shadeLayer(config.pattern, body.d, uid)}</g>`;
}

// Avatar complet, en texte. `full` : fond sombre plein cadre (Discord découpe en rond).
export function avatarMarkup(config, ink, { full = false, size = 512, uid = "a" }: { full?: any; size?: any; uid?: any } = {}) {
  if (full)
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 40 40"><rect width="40" height="40" fill="#1C1C1F"/><g transform="translate(5 4.5) scale(.75)">${faceMarkup(config, ink, uid)}</g></svg>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 40 40">${faceMarkup(config, ink, uid)}</svg>`;
}

// Motif plein cadre (bannière « sobre »).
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
