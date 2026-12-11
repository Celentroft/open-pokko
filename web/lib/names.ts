// Noms de Poks tirés au sort, d'inspiration anime : mots japonais, honorifiques, codes de mecha.
// Des noms originaux, pas ceux de personnages existants.

const BASES = [
  "Kaze", "Sora", "Ryu", "Kage", "Yuki", "Hikari", "Raiden", "Kitsune", "Ronin", "Shinobi",
  "Kaizen", "Tsuki", "Hoshi", "Mirai", "Akira", "Hayate", "Kumo", "Tengu", "Kaiju", "Neko",
  "Tanuki", "Sakura", "Hanabi", "Zenko", "Hinata", "Kenshi", "Daichi", "Kaito", "Haru", "Nami",
  "Rei", "Yami", "Kiba", "Taiga", "Arashi", "Hibiki", "Jin", "Ren", "Itsuki", "Kazuki",
  "Asuka", "Shion", "Noa", "Rin", "Sena", "Yoru", "Homura", "Suzu", "Mochi", "Kuma",
];
const COLORS = ["Kuro", "Shiro", "Aka", "Ao", "Kin", "Gin", "Midori", "Murasaki"];
const CREATURES = ["Ryu", "Kitsune", "Neko", "Tengu", "Oni", "Tanuki", "Okami", "Karasu", "Tora", "Usagi"];
const HONORIFICS = ["-kun", "-chan", "-san", "-sama", " Sensei", " Senpai"];
const MECHA_BEFORE = ["Neo ", "Shin ", "Hyper ", "Ultra "];
const MECHA_AFTER = [" Zero", " Prime", " MK-II", "-01", " EX", " Kai", " Omega"];
const TITLES = ["Ronin du Carnet", "Shinobi du Potager", "Sensei des Siestes", "Gardien du Thé", "Oracle de Shibuya", "Dragon du Dimanche"];

const pick = (list) => list[Math.floor(Math.random() * list.length)];

function draw() {
  const roll = Math.random();
  if (roll < 0.34) return pick(BASES);
  if (roll < 0.56) return pick(BASES) + pick(HONORIFICS);
  if (roll < 0.74) return `${pick(COLORS)} ${pick(CREATURES)}`;
  if (roll < 0.92) return Math.random() < 0.5 ? pick(MECHA_BEFORE) + pick(BASES) : pick(BASES) + pick(MECHA_AFTER);
  return pick(TITLES);
}

// Un nom qui n'est pas déjà pris (ni égal au nom actuel).
export function randomName(taken = []) {
  const used = new Set(taken.map((n) => n.trim().toLowerCase()));
  for (let i = 0; i < 40; i++) {
    const name = draw();
    if (!used.has(name.toLowerCase())) return name;
  }
  return `${pick(BASES)}-${Math.floor(Math.random() * 90 + 10)}`;
}
