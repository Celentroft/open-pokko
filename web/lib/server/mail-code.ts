// Le code ou le lien d'un mail de connexion : « Votre code : 482 913 », « Code de vérification 7Q4-PZ1 »,
// un lien « Se connecter ». Vide si le mail n'en contient pas.
export function extractCode(subject: string, text: string) {
  const all = `${subject}\n${text}`;
  const near = /(code|otp|pin|v[ée]rification|verification|connexion|login|sign[- ]?in|s[ée]curit[ée]|security|passcode|one[- ]time|usage unique|confirm)/i;
  let code = "";
  for (const line of all.split("\n")) {
    if (!near.test(line)) continue;
    // Chiffres, éventuellement coupés par une espace ou un tiret (123 456, 123-456), ou un code en lettres et chiffres.
    const digits = line.match(/(?<![\w-])(\d{3}[ -]?\d{3}|\d{4,8})(?![\w-])/);
    const mixed = line.match(/(?<![\w-])(?=[A-Z0-9-]*\d)(?=[A-Z0-9-]*[A-Z])[A-Z0-9]{3,4}-?[A-Z0-9]{3,4}(?![\w-])/);
    const found = digits?.[1] ?? mixed?.[0];
    if (found) {
      code = found.replace(/[ ]/g, "");
      break;
    }
  }
  // Une ligne seule faite d'un code, juste après une phrase qui en parle.
  if (!code) {
    const lines = all.split("\n").map((l) => l.trim());
    const at = lines.findIndex((l, i) => /^\d{4,8}$|^[A-Z0-9]{3,4}-?[A-Z0-9]{3,4}$/.test(l) && /\d/.test(l) && lines.slice(Math.max(0, i - 3), i).some((p) => near.test(p)));
    if (at >= 0) code = lines[at];
  }
  const links = [...all.matchAll(/https?:\/\/[^\s\]\)>"']+/g)].map((m) => m[0]);
  const link = links.find((l) => /(magic|login|signin|sign-in|verify|verif|confirm|auth|token|connexion|activate|valid)/i.test(l)) ?? "";
  return { code, link };
}
