// Calcul exact et dates : deux choses que les modèles font mal de tête.
// L'expression est analysée à la main, jamais exécutée.

const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E };
const FUNCTIONS: Record<string, (...n: number[]) => number> = {
  sqrt: Math.sqrt, abs: Math.abs, floor: Math.floor, ceil: Math.ceil, exp: Math.exp, ln: Math.log, log: Math.log10,
  sin: Math.sin, cos: Math.cos, tan: Math.tan, min: Math.min, max: Math.max,
  round: (n, digits = 0) => Number(`${Math.round(Number(`${n}e${digits}`))}e${-digits}`),
  mod: (a, b) => a - b * Math.floor(a / b),
  sum: (...n) => n.reduce((a, b) => a + b, 0),
  avg: (...n) => n.reduce((a, b) => a + b, 0) / n.length,
};

export function evaluate(source: string): number {
  const text = source.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/\*\*/g, "^").trim();
  if (!text || text.length > 500) throw new Error("Expression vide ou trop longue.");
  const tokens = text.match(/(\d+\.?\d*|\.\d+)(e[+-]?\d+)?|[a-z]+|\S/gi) ?? [];
  let at = 0;
  let depth = 0;
  const take = (token: string) => tokens[at] === token && (at++, true);
  const expect = (token: string) => {
    if (!take(token)) throw new Error(`Expression illisible${tokens[at] ? ` près de « ${tokens[at]} »` : " : il manque la fin"}.`);
  };
  const sum = (): number => {
    if (++depth > 60) throw new Error("Expression trop imbriquée.");
    let value = product();
    for (;;) {
      if (take("+")) value += product();
      else if (take("-")) value -= product();
      else break;
    }
    depth--;
    return value;
  };
  const product = (): number => {
    let value = unary();
    for (;;) {
      if (take("*")) value *= unary();
      else if (take("/")) {
        const by = unary();
        if (by === 0) throw new Error("Division par zéro.");
        value /= by;
      } else return value;
    }
  };
  const unary = (): number => {
    let sign = 1;
    while (tokens[at] === "-" || tokens[at] === "+") if (tokens[at++] === "-") sign = -sign;
    return sign * power();
  };
  const power = (): number => {
    let base = atom();
    while (take("%")) base /= 100;
    // À droite d'abord : 2^3^2 = 2^9.
    return take("^") ? base ** unary() : base;
  };
  const atom = (): number => {
    const token = tokens[at++];
    if (token === "(") {
      const value = sum();
      expect(")");
      return value;
    }
    if (/^[\d.]/.test(token ?? "") && token !== ".") return Number(token);
    const name = String(token ?? "").toLowerCase();
    if (Object.hasOwn(CONSTANTS, name)) return CONSTANTS[name];
    if (!Object.hasOwn(FUNCTIONS, name)) throw new Error(token ? `« ${token} » inconnu. Fonctions : ${Object.keys(FUNCTIONS).join(", ")}.` : "Il manque la fin de l'expression.");
    expect("(");
    const values = [sum()];
    while (take(",")) values.push(sum());
    expect(")");
    return FUNCTIONS[name](...values);
  };
  const value = sum();
  if (at < tokens.length) expect("");
  if (!Number.isFinite(value)) throw new Error("Ce calcul n'a pas de résultat.");
  // 0,1 + 0,2 = 0,3 : on retire l'erreur d'arrondi de la machine.
  return Number(value.toPrecision(14));
}

const DAY = 86_400_000;
const day = (text: unknown) => {
  const match = String(text ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  const date = match ? new Date(Date.UTC(+match[1], +match[2] - 1, +match[3])) : null;
  // « 2026-02-31 » n'existe pas : JavaScript la décalerait sans rien dire.
  if (!date || date.toISOString().slice(0, 10) !== match[0]) throw new Error("Date invalide : écris-la AAAA-MM-JJ.");
  return date;
};
const isoWeek = (date: Date) => {
  const thursday = new Date(date.getTime() + (4 - (date.getUTCDay() || 7)) * DAY);
  return Math.ceil(((thursday.getTime() - Date.UTC(thursday.getUTCFullYear(), 0, 1)) / DAY + 1) / 7);
};
const tell = (date: Date) => ({
  date: date.toISOString().slice(0, 10),
  day: date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }),
  week: isoWeek(date),
});

export function dates(args: any, today = new Date()) {
  const local = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const from = day(args.from || local);
  const months = Math.round(Number(args.add_months) || 0);
  const days = Math.round(Number(args.add_days) || 0);
  if (Math.abs(months) > 12_000 || Math.abs(days) > 400_000) throw new Error("C'est trop loin.");
  const result: any = { from: tell(from) };
  if (months || days) {
    // 31 janvier + 1 mois : le dernier jour de février, pas le 3 mars.
    const month = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + months, 1));
    const last = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)).getUTCDate();
    month.setUTCDate(Math.min(from.getUTCDate(), last));
    result.result = tell(new Date(month.getTime() + days * DAY));
  }
  if (args.to) {
    const to = day(args.to);
    result.to = tell(to);
    result.days_between = Math.round((to.getTime() - from.getTime()) / DAY);
  }
  return result;
}
