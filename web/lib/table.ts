// Les tableaux que montre un Pok : lire un nombre écrit à la française, trier, chercher, exporter.

export type Cell = string | number | null;

const blank = (cell: Cell) => cell === null || cell === "";

// « 1 234,5 € », « +2,1 % », « −3 » → le nombre ; sinon null.
export function numberOf(cell: Cell): number | null {
  if (typeof cell === "number") return Number.isFinite(cell) ? cell : null;
  if (typeof cell !== "string") return null;
  const m = cell.replace(/[\s\u00a0\u202f]/g, "").replace("−", "-").replace(",", ".").match(/^([+-]?\d+(?:\.\d+)?)(?:%|[€$£]|(?:k|m|md|kg|g|km|cm|mm|l|h|min|s|ms|ko|mo|go|to|x)\b)?$/i);
  return m ? Number(m[1]) : null;
}

// Une colonne est numérique quand toutes ses cases pleines le sont : elle s'aligne à droite et se trie par valeur.
export function numericColumns(columns: string[], rows: Cell[][]) {
  return columns.map((_, c) => {
    const filled = rows.map((r) => r[c]).filter((v) => !blank(v));
    return filled.length > 0 && filled.every((v) => numberOf(v) !== null);
  });
}

// Tri stable ; les cases vides vont toujours en bas, quel que soit le sens.
export function sortRows(rows: Cell[][], column: number, numeric: boolean, descending: boolean, locale?: string) {
  const sign = descending ? -1 : 1;
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      const x = a.row[column];
      const y = b.row[column];
      if (blank(x) || blank(y)) return blank(x) && blank(y) ? a.index - b.index : blank(x) ? 1 : -1;
      const order = numeric ? numberOf(x)! - numberOf(y)! : String(x).localeCompare(String(y), locale, { numeric: true, sensitivity: "base" });
      return order * sign || a.index - b.index;
    })
    .map((e) => e.row);
}

const plain = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Chaque mot tapé doit se trouver quelque part dans la ligne, sans tenir compte des accents ni des majuscules.
export function filterRows(rows: Cell[][], query: string) {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (!words.length) return rows;
  return rows.filter((row) => {
    const line = plain(row.map((c) => (blank(c) ? "" : String(c))).join(" "));
    return words.every((w) => line.includes(w));
  });
}

// En français, Excel attend des point-virgules ; ailleurs, des virgules.
export function toCsv(columns: string[], rows: Cell[][], separator = ",") {
  const quote = (cell: Cell) => {
    const text = blank(cell) ? "" : String(cell);
    return new RegExp(`["\\n\\r${separator}]`).test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return [columns, ...rows].map((row) => row.map(quote).join(separator)).join("\r\n");
}
