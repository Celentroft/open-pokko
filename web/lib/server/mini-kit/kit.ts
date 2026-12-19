// Les morceaux dont un modèle se sert pour écrire une mini-app (mode d'emploi : guide.ts). Ce texte part dans la page, sous
// les yeux de qui la relit : il reste lisible, sans accent grave ni « dollar-accolade ». Il ne s'exécute que dans la cage.
// Il pardonne beaucoup (un nom d'option voisin, une date vide), et dit le reste dans la console, où trial.ts l'entend.
export const KIT = String.raw`
(() => {
  "use strict";
  const lang = navigator.language || "en";
  const french = lang.startsWith("fr");
  const say = (fr, en) => (french ? fr : en);
  const TONES = { orange: "#F97316", red: "#F87171", pink: "#F472B6", purple: "#A78BFA", blue: "#60A5FA", teal: "#2DD4BF", green: "#4ADE80", yellow: "#FACC15", gray: "#A1A1AA" };
  const tone = (color, spare) => (color ? TONES[color] || (/^#[0-9a-f]{6}$/i.test(color) ? color : spare) : spare);
  const fault = (text) => console.error("[kit] " + text);
  const isNode = (value) => value instanceof Node;
  const list_ = (value) => (Array.isArray(value) ? value : value === null || value === undefined ? [] : [value]);
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

  // ── Éléments ──
  // Ce que la personne tape reste du texte : rien de tapé ici ne peut devenir du code.
  function el(tag, props, ...inside) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
      if (value === undefined || value === null || value === false) continue;
      if (key === "style" && typeof value === "object") for (const [name, v] of Object.entries(value)) name.startsWith("--") ? node.style.setProperty(name, v) : (node.style[name] = v);
      else if (/^on[A-Z]/.test(key) && typeof value === "function") node.addEventListener(key.slice(2).toLowerCase(), (event) => run(value, event));
      else if (key in node && key !== "list" && key !== "form") node[key] = value;
      else node.setAttribute(key, value === true ? "" : value);
    }
    node.append(...flat(inside));
    return node;
  }
  const flat = (parts) => [parts].flat(9).filter((p) => p !== null && p !== undefined && p !== false && p !== true && p !== "").map((p) => (isNode(p) ? p : String(p)));
  function svg(tag, props, ...inside) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [key, value] of Object.entries(props || {})) node.setAttribute(key, value);
    node.append(...inside);
    return node;
  }
  const hasIcon = (name) => typeof name === "string" && Object.hasOwn(ICONS, name);
  function icon(name) {
    const node = svg("svg", { viewBox: "0 0 24 24", class: "i", "aria-hidden": "true" });
    if (hasIcon(name)) node.innerHTML = ICONS[name];
    else fault("icône inconnue : « " + name + " »");
    return node;
  }
  // Une icône par son nom ; une émoji ou une lettre passent aussi.
  const mark = (name) => (hasIcon(name) || /^[a-z0-9-]{3,}$/.test(name) ? icon(name) : String(name));

  // ── Les options d'un morceau ──
  // Les petits modèles disent « label » pour « title », « onTap » pour « onClick » : on comprend. Le reste est signalé.
  const SAME = {
    title: ["label", "name", "heading"], label: ["title", "name", "text"], onClick: ["onTap", "onPress", "action", "run", "handler"], onTap: ["onClick", "onPress", "onDay"], onSave: ["onSubmit", "save", "onAdd", "submit"],
    onChange: ["change", "onSelect", "onPick", "onInput"], note: ["subtitle", "description", "detail", "hint", "sub", "text"], value: ["amount", "number", "selected"], items: ["data", "list", "rows"], data: ["items", "values", "points"],
    button: ["submitLabel", "submit", "cta"], show: ["render", "content", "item", "children", "view"], color: ["tone", "accent"], options: ["choices", "items"], text: ["message", "title", "label"], max: ["goal", "total", "target"], goal: ["target", "max"],
    onDone: ["onEnd", "onFinish", "onComplete", "done"], cell: ["show", "render"], done: ["checked"], onDirection: ["onSwipe", "onKey", "onMove"], remove: ["deletable", "onDelete", "delete"], edit: ["fields"], screens: ["tabs", "pages"], empty: ["emptyText", "placeholder"],
  };
  function read(what, given, keys) {
    if (!given || typeof given !== "object" || Array.isArray(given)) {
      fault(what + " attend un objet : " + what + "({ " + keys.slice(0, 3).join(", ") + " })");
      given = {};
    }
    const o = { ...given };
    for (const key of Object.keys(o)) {
      if (keys.includes(key)) continue;
      const known = keys.find((k) => o[k] === undefined && (SAME[k] || []).includes(key));
      if (known) o[known] = o[key];
      else if (o[key] !== undefined) fault(what + " ne connaît pas l'option « " + key + " ». Options : " + keys.join(", "));
    }
    return o;
  }
  const action = (what, fn) => {
    if (typeof fn === "function") return fn;
    fault(what + " : il manque une fonction");
    return () => {};
  };

  // ── Ce que l'app retient ──
  const KEY = "app";
  let state = null;
  let saved = "";
  let saveTimer = 0;
  function remember(start) {
    if (state) throw new Error("remember() ne s'appelle qu'une fois : mets tout dans le même objet");
    if (!start || typeof start !== "object" || Array.isArray(start)) throw new Error("remember() attend un objet, ex. remember({ items: [] })");
    let old = null;
    try {
      old = JSON.parse(localStorage.getItem(KEY));
    } catch {}
    state = { ...start };
    // Une version d'avant a pu écrire ces données : ce qui n'a plus la bonne forme reprend la valeur de départ.
    const kind = (value) => (Array.isArray(value) ? "list" : value === null ? "none" : typeof value);
    for (const [key, value] of Object.entries(old && typeof old === "object" ? old : {}))
      if (!(key in start) || start[key] === null || start[key] === undefined || value === null || kind(value) === kind(start[key])) state[key] = value;
    saved = JSON.stringify(state);
    return state;
  }
  function save() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    if (!state) return;
    const now = JSON.stringify(state);
    if (now === saved) return;
    saved = now;
    try {
      localStorage.setItem(KEY, now);
    } catch {
      toast(say("Il n’y a plus de place pour enregistrer.", "There is no room left to save."));
    }
  }
  const saveSoon = () => (saveTimer = saveTimer || setTimeout(save, 1000));
  addEventListener("pagehide", save);
  addEventListener("visibilitychange", () => document.hidden && save());

  // La liste de l'état où se trouve cet objet : c'est de là qu'on l'enlève, même affiché trié ou filtré.
  function homeOf(item, where = state, depth = 0) {
    if (!where || typeof where !== "object" || depth > 5) return null;
    if (Array.isArray(where) && where.includes(item)) return where;
    for (const value of Object.values(where)) {
      const found = homeOf(item, value, depth + 1);
      if (found) return found;
    }
    return null;
  }
  function remove(item) {
    const home = homeOf(item);
    if (!home) return fault("remove : cet objet n'est pas dans remember(). Affiche les objets eux-mêmes, pas des copies.");
    const at = home.indexOf(item);
    home.splice(at, 1);
    toast(say("Supprimé", "Deleted"), { button: say("Annuler", "Undo"), onClick: () => home.splice(at, 0, item) });
    draw();
  }

  // ── Dessiner ──
  // Après chaque geste : on enregistre, et l'écran se redessine avec l'état d'aujourd'hui.
  let spec = null;
  let tab = 0;
  let busy = false;
  let asked = false;
  const sheets = [];
  const drafts = new Map(); // ce qui est tapé et pas encore envoyé
  const was = new Map(); // les dernières valeurs dessinées, pour que les barres glissent au lieu de sauter
  const open = new Map(); // ce qui est déplié ou choisi à l'écran, sans être enregistré
  let place = ""; // l'écran en cours de dessin : deux listes de même nom ne se mélangent pas

  function run(fn, ...args) {
    let back;
    asked = false;
    try {
      back = fn(...args);
    } catch (error) {
      reportError(error);
      toast(say("Ça n’a pas marché.", "That did not work."));
    }
    // Une question est posée (confirm) : le bouton doit rester là pour la réponse.
    if (asked) return back;
    if (back && typeof back.then === "function") back.then(refresh, (error) => (reportError(error), refresh()));
    refresh();
    return back;
  }
  function refresh() {
    save();
    draw();
  }
  const question = (real) => (...args) => {
    const answer = real.apply(window, args);
    if (answer === false || answer === null) asked = true;
    return answer;
  };
  window.confirm = question(window.confirm);
  window.prompt = question(window.prompt);

  // Un morceau de taille qui change : il part de sa taille d'avant.
  function grow(node, name, key, from, to) {
    key = place + "/" + key + "/" + name;
    const before = was.has(key) ? was.get(key) : from;
    was.set(key, to);
    node.style[name] = before;
    if (before !== to) requestAnimationFrame(() => requestAnimationFrame(() => (node.style[name] = to)));
  }
  const held = () => {
    const at = document.activeElement;
    if (!at || at === document.body) return null;
    const mark = at.dataset.k || at.getAttribute("aria-label") || at.textContent;
    let range = null;
    try {
      range = [at.selectionStart, at.selectionEnd];
    } catch {}
    return () => {
      const box = sheets.length ? sheets[sheets.length - 1].box : document.body;
      const next = [...box.querySelectorAll(at.tagName.toLowerCase())].find((n) => (n.dataset.k || n.getAttribute("aria-label") || n.textContent) === mark);
      if (!next || next === document.activeElement) return;
      next.focus({ preventScroll: true });
      try {
        if (range && range[0] !== null) next.setSelectionRange(range[0], range[1]);
      } catch {}
    };
  };
  function broken(error) {
    reportError(error);
    return empty({ icon: "x", text: say("Cet écran a un problème : ", "This screen has a problem: ") + (error && error.message) });
  }
  function fill(node, where, show) {
    place = where;
    let parts;
    try {
      parts = flat([show()]);
    } catch (error) {
      parts = [broken(error)];
    }
    node.replaceChildren(...parts.map((p) => (isNode(p) ? p : text(p))));
    // Un seul grand bouton sombre par écran : les suivants se font discrets.
    [...node.querySelectorAll("button.btn.main")].slice(1).forEach((b) => b.form || b.closest(".clock") || (b.className = "btn wide"));
  }
  let shown = -1;
  function draw() {
    if (!spec || busy) return;
    busy = true;
    const back = held();
    const root = document.getElementById("root");
    const fresh = shown !== tab;
    const screens = spec.screens;
    const screen = screens[tab];
    const height = root.offsetHeight;
    const y = scrollY;
    // La hauteur ne s'effondre pas pendant qu'on redessine : la page ne saute pas.
    root.style.minHeight = fresh ? "" : height + "px";
    const body = el("div", { className: "stack" + (fresh ? " fresh" : "") });
    let under = screen.note;
    try {
      if (typeof under === "function") under = under();
    } catch (error) {
      reportError(error);
      under = "";
    }
    fill(body, "s" + tab, screen.show);
    const named = screen.title || (tab === 0 ? spec.title : screen.name);
    const head = el("header", { className: "top" }, el("h1", {}, named), under && under !== named && el("p", { className: "under" }, under));
    root.className = screens.length > 1 ? "tabbed" : "";
    root.replaceChildren(head, body);
    if (screens.length > 1)
      root.append(
        el("nav", { className: "tabs" }, screens.map((s, i) =>
          el("button", { type: "button", "aria-current": i === tab ? "page" : undefined, onclick: () => go(i) }, s.icon && icon(s.icon), el("span", {}, s.name)))),
      );
    for (const sheet of sheets) fill(sheet.body, sheet.key, sheet.show);
    root.style.minHeight = "";
    scrollTo(0, fresh ? 0 : y);
    shown = tab;
    busy = false;
    if (back) back();
  }
  function go(where) {
    const i = typeof where === "number" ? where : spec.screens.findIndex((s) => s.name === where);
    if (!spec.screens[i]) return fault("go : aucun écran ne s'appelle « " + where + " »");
    tab = i;
    closeSheet(true);
    refresh();
  }

  function app(given) {
    const o = read("app", given, ["title", "color", "emoji", "currency", "note", "screens", "show"]);
    if (spec) throw new Error("app() ne s'appelle qu'une fois");
    const screens = list_(o.screens && o.screens.length ? o.screens : { name: o.title, note: o.note, show: o.show }).map((s, i) => {
      const screen = read("un écran", s, ["name", "icon", "title", "note", "show"]);
      screen.name = screen.name || screen.title || "Page " + (i + 1);
      screen.show = action("l'écran « " + screen.name + " » (show)", screen.show);
      return screen;
    });
    if (screens.length > 5) fault("5 écrans au plus");
    if (o.color && !tone(o.color)) fault("couleur inconnue : « " + o.color + " ». Couleurs : " + Object.keys(TONES).join(", "));
    document.documentElement.lang = lang;
    document.documentElement.style.setProperty("--accent", tone(o.color, TONES.orange));
    currency = o.currency || currency;
    spec = { title: o.title || document.title, screens };
    draw();
  }

  // ── Textes et chiffres ──
  let currency = french ? "EUR" : /^en-GB/.test(lang) ? "GBP" : "USD";
  const asNumber = (n) => (typeof n === "string" ? Number(n.replace(/\s/g, "").replace(",", ".")) : Number(n));
  const number = (n, digits = 1) => asNumber(n || 0).toLocaleString(lang, { maximumFractionDigits: digits });
  const money = (n) => {
    const value = asNumber(n || 0);
    return value.toLocaleString(lang, { style: "currency", currency, minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 });
  };
  const percent = (part, total) => (total ? Math.round((part / total) * 100) : 0) + (french ? " %" : "%");
  const two = (n) => String(n).padStart(2, "0");
  const keyOf = (d) => d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate());
  // Une date est un texte « 2026-12-19 » : elle se range, se compare et s'enregistre telle quelle.
  function asDate(value) {
    if (value instanceof Date) return value;
    const found = typeof value === "string" && /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(value);
    return found && !/Z$/.test(value) ? new Date(+found[1], found[2] - 1, +found[3], +(found[4] || 0), +(found[5] || 0)) : new Date(value);
  }
  const today = () => keyOf(new Date());
  const now = () => two(new Date().getHours()) + ":" + two(new Date().getMinutes());
  const addDays = (day, n) => {
    const d = asDate(day);
    d.setDate(d.getDate() + n);
    return keyOf(d);
  };
  const daysBetween = (a, b) => Math.round((asDate(String(b).slice(0, 10)) - asDate(String(a).slice(0, 10))) / 86400000);
  const lastDays = (n) => Array.from({ length: n }, (_, i) => addDays(today(), i - n + 1));
  const monthOf = (day) => String(day || today()).slice(0, 7);
  const weekStart = (day) => addDays(day || today(), -((asDate(day || today()).getDay() + 6) % 7));
  const FORMS = { short: { day: "numeric", month: "short" }, long: { weekday: "long", day: "numeric", month: "long" }, day: { weekday: "short" }, month: { month: "long", year: "numeric" }, full: { day: "numeric", month: "long", year: "numeric" } };
  const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  function date(day, form = "near") {
    if (!day) return "";
    if (/^\d{4}-\d{2}$/.test(day)) return upper(asDate(day + "-01").toLocaleDateString(lang, FORMS.month));
    const d = asDate(day);
    if (isNaN(d)) return String(day);
    if (FORMS[form]) return upper(d.toLocaleDateString(lang, FORMS[form]));
    const away = daysBetween(today(), keyOf(d));
    const near = { 0: say("Aujourd’hui", "Today"), 1: say("Demain", "Tomorrow"), "-1": say("Hier", "Yesterday") }[away];
    return near || upper(d.toLocaleDateString(lang, Math.abs(away) < 7 ? FORMS.long : FORMS.short));
  }
  function duration(seconds) {
    const s = Math.max(0, Math.round(seconds || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor(s / 60) % 60;
    if (h) return h + " h" + (m ? " " + two(m) : "");
    return m ? m + " min" : s + " s";
  }
  const by = (key) => (typeof key === "function" ? key : key === undefined ? (x) => x : (x) => x && x[key]);
  const sum = (items, key) => list_(items).reduce((total, x) => total + (asNumber(by(key)(x)) || 0), 0);
  const average = (items, key) => (list_(items).length ? sum(items, key) / items.length : 0);
  const sortBy = (items, key, down) => [...list_(items)].sort((a, b) => {
    const x = by(key)(a);
    const y = by(key)(b);
    return (x === y ? 0 : x === undefined || x === null ? 1 : y === undefined || y === null ? -1 : typeof x === "string" && typeof y === "string" ? x.localeCompare(y, lang) : x < y ? -1 : 1) * (down ? -1 : 1);
  });
  const groupBy = (items, key) => {
    const groups = {};
    for (const x of list_(items)) (groups[by(key)(x)] = groups[by(key)(x)] || []).push(x);
    return groups;
  };
  // Depuis combien de jours d'affilée ; aujourd'hui pas encore fait ne casse rien.
  function streak(done) {
    const has = typeof done === "function" ? done : Array.isArray(done) ? (d) => done.includes(d) : (d) => !!(done && done[d]);
    let day = today();
    if (!has(day)) day = addDays(day, -1);
    let n = 0;
    while (n < 5000 && has(day)) {
      n++;
      day = addDays(day, -1);
    }
    return n;
  }
  const random = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
  const shuffle = (items) => {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
      const j = random(0, i);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  const pick = (items) => items[random(0, items.length - 1)];
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  // ── Les morceaux d'un écran ──
  const text = (value, size) => el("p", { className: "text" + (size === "big" ? " big" : "") }, value);
  const title = (value) => el("h2", {}, value);
  const card = (...parts) => {
    const named = typeof parts[0] === "string" && parts.length > 1 ? parts.shift() : null;
    return el("section", { className: "card stack" }, named && el("h3", {}, named), flat(parts).map((p) => (isNode(p) ? p : text(p))));
  };
  const row = (...parts) => el("div", { className: "row" }, parts);

  function ring(share, inside, size) {
    const r = 50 - size / 2;
    const round = 2 * Math.PI * r;
    const bar = svg("circle", { cx: 50, cy: 50, r, class: "fill", "stroke-dasharray": round });
    const track = svg("svg", { viewBox: "0 0 100 100", class: "track", "aria-hidden": "true" }, svg("circle", { cx: 50, cy: 50, r }), bar);
    return { track, bar, at: (part) => round * (1 - clamp(part || 0, 0, 1)), round };
  }
  function hero(given) {
    const o = read("hero", given, ["value", "label", "note", "progress", "icon"]);
    const value = String(o.value === undefined ? "" : o.value);
    const node = el("section", { className: "hero" }, el("div", { className: "says" }, o.label && el("p", { className: "label" }, o.label), el("p", { className: "value" + (value.length > 12 ? " words" : ""), style: { "--n": Math.max(3, value.length) } }, value), o.note && el("p", { className: "note" }, o.note)));
    if (typeof o.progress === "number") {
      if (o.progress > 1.5) fault("hero : progress va de 0 à 1 (ici " + o.progress + ")");
      const { track, bar, at, round } = ring(o.progress, "", 11);
      if (o.progress <= 0) bar.style.visibility = "hidden";
      grow(bar, "strokeDashoffset", "hero", String(round), String(at(o.progress)));
      node.append(el("div", { className: "ring" }, track, el("span", {}, Math.round(o.progress * 100) + "%")));
    } else if (o.icon) node.append(icon(o.icon));
    return node;
  }
  const stats = (...given) => {
    const all = given.flat().filter(Boolean);
    // Trois de front, sauf si un chiffre est trop long pour ça.
    const three = all.length === 3 && all.every((s) => String(s.value).length <= 7);
    return el("div", { className: "stats" + (three ? " three" : "") }, all.map((s) => {
      const o = read("stats", s, ["value", "label", "icon", "note"]);
      if (o.value === undefined || o.value === "" || !o.label) fault("stats : chaque chiffre doit être { value, label }, sans case vide");
      return el("div", { className: "stat" }, o.icon && icon(o.icon), el("b", {}, String(o.value === undefined ? "" : o.value)), el("span", {}, o.label, o.note && [el("br"), o.note]));
    }));
  };

  function button(label, onClick, options) {
    if (label && typeof label === "object" && !isNode(label)) {
      options = label;
      onClick = options.onClick || options.onTap || options.action;
      label = options.label || options.title || options.text;
    }
    const o = typeof options === "string" ? { style: options } : options || {};
    const act = action("button « " + label + " »", onClick);
    const style = ["main", "danger"].includes(o.style) ? " " + o.style : "";
    return el("button", { type: "button", className: "btn" + style + (style ? "" : " wide"), disabled: !!o.disabled, onclick: () => run(act) }, o.icon && icon(o.icon), el("span", {}, label));
  }
  const buttons = (...parts) => el("div", { className: "row-buttons" }, parts);

  function empty(given) {
    const o = read("empty", typeof given === "string" ? { text: given } : given, ["icon", "text"]);
    return el("div", { className: "empty" }, el("span", { className: "mark" }, icon(hasIcon(o.icon) ? o.icon : "sparkles")), el("p", {}, o.text || say("Rien pour l’instant.", "Nothing yet.")));
  }

  function list(given, show) {
    if (Array.isArray(given)) given = { items: given, ...(typeof show === "function" ? { show } : show) };
    const o = read("list", given, ["title", "items", "show", "check", "onCheck", "edit", "onEdit", "remove", "onClick", "group", "empty", "limit"]);
    const items = list_(o.items);
    const view = typeof o.show === "function" ? o.show : (x) => (typeof x === "object" ? { title: x.title || x.name || x.text } : { title: x });
    const key = place + "/list/" + (o.title || "") + (o.check || "");
    const limit = open.get(key) || o.limit || 40;
    const fields = o.edit && list_(typeof o.edit === "function" ? [] : o.edit);
    let last = null;
    const rows = [];
    items.slice(0, limit).forEach((item, i) => {
      if (o.group) {
        const name = by(o.group)(item);
        if (name !== last) rows.push(el("li", { className: "group" }, (last = name)));
      }
      const given = view(item, i);
      const v = read("list show", given && typeof given === "object" ? given : { title: given }, ["title", "note", "value", "icon", "color", "done"]);
      const name = String(v.title === undefined || v.title === null ? "" : v.title);
      if (!name.trim()) fault("list : une ligne n'a pas de title. Vérifie le nom du champ que show renvoie (l'objet a : " + Object.keys(Object(item)).join(", ") + ")");
      const done = o.check ? (typeof o.check === "function" ? !!o.check(item) : !!item[o.check]) : !!v.done;
      const tap = o.onClick ? () => o.onClick(item, i) : fields ? () => editSheet(item, fields, o, name) : null;
      const inside = [
        (v.icon || v.color) && el("span", { className: "badge", style: { "--tone": tone(v.color, "var(--accent)") } }, v.icon ? mark(v.icon) : name.charAt(0).toUpperCase()),
        el("span", { className: "words" }, el("b", {}, name), v.note !== undefined && v.note !== "" && v.note !== null && el("small", {}, v.note)),
        v.value !== undefined && v.value !== null && v.value !== "" && el("span", { className: "value" }, String(v.value)),
      ];
      rows.push(
        el("li", { className: "item" + (done ? " done" : "") },
          o.check && el("button", { type: "button", className: "tick", role: "checkbox", "aria-checked": String(done), "aria-label": name, onclick: () => run(() => {
            if (typeof o.check === "string") item[o.check] = !done;
            if (o.onCheck) o.onCheck(item, !done);
          }) }, el("i", {}, icon("check"))),
          tap ? el("button", { type: "button", className: "open", onclick: () => run(tap) }, inside) : el("div", { className: "open" }, inside),
          o.remove && !fields && el("button", { type: "button", className: "act", "aria-label": say("Supprimer ", "Delete ") + name, onclick: () => run(() => (typeof o.remove === "function" ? o.remove(item, i) : remove(item))) }, icon("trash-2"))),
      );
    });
    const more = items.length - limit;
    return el("div", { className: "stack" },
      o.title && title(o.title),
      rows.length ? el("ul", { className: "list" }, rows) : o.empty !== false && empty(o.empty || ""),
      more > 0 && button(say("Voir la suite", "Show more") + " (" + more + ")", () => open.set(key, limit + 60)));
  }
  function editSheet(item, fields, o, name) {
    sheet({
      title: name,
      show: () => [
        form({ fields: fields.map((f) => (typeof f === "string" ? { name: f, value: item[f] } : { ...f, value: item[f.name] })), open: true, button: say("Enregistrer", "Save"), onSave: (values) => {
          Object.assign(item, values);
          if (!homeOf(item)) fault("list edit : cet objet n'est pas dans remember(). Affiche les objets eux-mêmes, pas des copies.");
          if (o.onEdit) o.onEdit(item, values);
          closeSheet(true);
        } }),
        o.remove !== false && button(say("Supprimer", "Delete"), () => {
          closeSheet(true);
          typeof o.remove === "function" ? o.remove(item) : remove(item);
        }, { style: "danger", icon: "trash-2" }),
      ],
    });
  }

  // ── Formulaires ──
  const FIELD = ["name", "label", "type", "options", "value", "placeholder", "optional", "min", "max", "step", "unit", "many"];
  const TYPES = ["text", "long", "number", "money", "date", "time", "choice", "switch", "slider", "stars"];
  const KINDS = { textarea: "long", multiline: "long", notes: "long", select: "choice", radio: "choice", checkbox: "switch", toggle: "switch", boolean: "switch", range: "slider", rating: "stars", amount: "money", price: "money", integer: "number", string: "text", email: "text", tel: "text" };
  function readField(given) {
    const f = read("un champ", typeof given === "string" ? { name: given } : given, FIELD);
    if (!f.name) f.name = f.label;
    if (!f.name) fault("un champ n'a pas de name");
    f.name = String(f.name || "champ");
    f.label = f.label || upper(f.name);
    f.type = KINDS[f.type] || f.type || (f.options ? "choice" : "text");
    if (!TYPES.includes(f.type)) {
      fault("type de champ inconnu : « " + f.type + " ». Types : " + TYPES.join(", "));
      f.type = "text";
    }
    f.options = list_(typeof f.options === "function" ? f.options() : f.options).map((x) => (x && typeof x === "object" ? { ...x, value: x.value === undefined ? x.name || x.label : x.value, label: x.label || x.name || String(x.value) } : { value: x, label: String(x) }));
    if (f.type === "choice" && !f.options.length) fault("le champ « " + f.name + " » (choice) n'a pas d'options");
    return f;
  }
  const startOf = (f) => {
    if (f.value !== undefined && f.value !== null) return f.value;
    if (f.type === "date") return f.optional ? "" : today();
    if (f.type === "time") return f.optional ? "" : now();
    if (f.type === "choice") return f.many ? [] : f.optional || !f.options[0] ? "" : f.options[0].value;
    if (f.type === "switch") return false;
    if (f.type === "slider") return f.min || 0;
    if (f.type === "stars") return 0;
    return "";
  };
  let fieldCount = 0;
  function control(f, key, draft) {
    const set = (value) => {
      draft[f.name] = value;
    };
    const value = draft[f.name];
    const label = el("span", {}, f.label, f.optional && el("small", {}, " " + say("(facultatif)", "(optional)")));
    if (f.type === "choice" && f.options.length <= 12) {
      const group = "g" + ++fieldCount;
      const has = (x) => (f.many ? list_(draft[f.name]).includes(x) : draft[f.name] === x);
      return el("fieldset", { className: "field" }, el("legend", {}, f.label), el("div", { className: "chips" }, f.options.map((x) => {
        const box = el("input", { type: f.many ? "checkbox" : "radio", name: group, checked: has(x.value), "data-k": key + "/" + f.name + "/" + x.label });
        box.onchange = () => set(f.many ? f.options.map((y) => y.value).filter((y) => (y === x.value ? box.checked : has(y))) : x.value);
        return el("label", { className: "chip" }, box, x.color && !x.icon && el("i", { className: "dot", style: { "--tone": tone(x.color, "var(--accent)") } }), x.icon && mark(x.icon), el("span", {}, x.label));
      })));
    }
    if (f.type === "switch") {
      const box = el("input", { type: "checkbox", role: "switch", checked: !!value, "data-k": key + "/" + f.name });
      box.onchange = () => set(box.checked);
      return el("label", { className: "switch" }, el("span", {}, f.label), box);
    }
    if (f.type === "slider") {
      const out = el("output", {}, number(value) + (f.unit ? " " + f.unit : ""));
      const bar = el("input", { type: "range", min: f.min || 0, max: f.max || 10, step: f.step || 1, "data-k": key + "/" + f.name });
      bar.value = value;
      bar.oninput = () => {
        set(Number(bar.value));
        out.textContent = number(bar.value) + (f.unit ? " " + f.unit : "");
      };
      return el("label", { className: "field" }, label, el("span", { className: "slide", style: { fontWeight: 400 } }, bar, out));
    }
    if (f.type === "stars") {
      const box = el("div", { className: "stars" });
      const paint = () => box.replaceChildren(...[1, 2, 3, 4, 5].map((n) => {
        const star = el("button", { type: "button", className: n <= draft[f.name] ? "on" : "", "aria-label": f.label + " : " + n + "/5", "aria-pressed": String(n === draft[f.name]) }, icon("star"));
        star.onclick = () => (set(n), paint(), box.children[n - 1].focus());
        return star;
      }));
      paint();
      return el("fieldset", { className: "field" }, el("legend", {}, f.label), box);
    }
    const figures = f.type === "number" || f.type === "money";
    const input = el(f.type === "long" ? "textarea" : f.type === "choice" ? "select" : "input", { className: "input", "data-k": key + "/" + f.name, required: !f.optional, maxLength: f.type === "long" ? 4000 : f.type === "text" ? 300 : undefined, placeholder: f.placeholder, autocomplete: "off" },
      f.type === "choice" && [f.optional && el("option", { value: "" }, "–"), f.options.map((x, i) => el("option", { value: String(i), selected: x.value === value }, x.label))]);
    if (f.type === "date" || f.type === "time") input.type = f.type;
    if (figures) input.inputMode = "decimal";
    if (f.type !== "choice") input.value = figures && french ? String(value).replace(".", ",") : value;
    const check = () => {
      if (!figures) return;
      const n = input.value.trim() === "" ? null : asNumber(input.value);
      const wrong = n === null ? "" : !Number.isFinite(n) ? say("Écris un nombre.", "Type a number.") : f.min !== undefined && n < f.min ? say("Au moins ", "At least ") + f.min + "." : f.max !== undefined && n > f.max ? say("Au plus ", "At most ") + f.max + "." : "";
      input.setCustomValidity(wrong);
    };
    const heard = () => {
      set(f.type === "choice" ? (input.value === "" ? "" : f.options[input.value].value) : input.value);
      check();
    };
    input.oninput = input.onchange = heard;
    check();
    const unit = f.type === "money" ? (0).toLocaleString(lang, { style: "currency", currency }).replace(/[\d\s.,]/g, "") : f.unit;
    return el("label", { className: "field" }, label, figures && unit ? el("span", { className: "unit" }, input, el("i", {}, unit)) : input);
  }
  function form(given) {
    const o = read("form", given, ["title", "fields", "button", "icon", "style", "onSave", "open"]);
    const fields = list_(o.fields).map(readField);
    const onSave = action("form (onSave)", o.onSave);
    const name = o.title || o.button || say("Ajouter", "Add");
    const quick = fields.length === 1 && ["text", "number", "money"].includes(fields[0].type);
    // Un long formulaire ne reste pas étalé sur l'écran : un bouton l'ouvre.
    if (!o.open && !quick)
      return button(name, () => sheet({ title: name, show: () => form({ ...o, title: undefined, open: true, onSave: (values) => {
        const back = onSave(values);
        if (back !== false) closeSheet(true);
        return back;
      } }) }), { style: o.style || "main", icon: hasIcon(o.icon) ? o.icon : "plus" });
    const key = place + "/form/" + (o.title || "") + fields.map((f) => f.name).join();
    if (!drafts.has(key)) drafts.set(key, Object.fromEntries(fields.map((f) => [f.name, startOf(f)])));
    const draft = drafts.get(key);
    for (const f of fields) if (!(f.name in draft)) draft[f.name] = startOf(f);
    const node = el("form", { className: quick && !o.open ? "quick" : "" }, o.title && !quick && el("h3", {}, o.title), fields.map((f) => control(f, key, draft)), el("button", { className: "btn" + (quick && !o.open ? "" : " main") }, quick && !o.open ? [icon(hasIcon(o.icon) ? o.icon : "plus"), el("span", {}, o.button || say("Ajouter", "Add"))] : o.button || say("Enregistrer", "Save")));
    if (quick && !o.open) node.querySelector("input").placeholder = fields[0].placeholder || fields[0].label;
    node.addEventListener("submit", (event) => {
      event.preventDefault();
      const values = {};
      for (const f of fields) {
        const value = draft[f.name];
        values[f.name] = f.type === "number" || f.type === "money" ? (String(value).trim() === "" ? null : asNumber(value)) : typeof value === "string" ? value.trim() : value;
        if (!f.optional && (f.type === "text" || f.type === "long") && !values[f.name]) return;
      }
      drafts.delete(key);
      run(() => {
        if (onSave(values) === false) drafts.set(key, draft);
      });
    });
    return node;
  }

  function choice(given) {
    const o = read("choice", given, ["label", "options", "value", "onChange"]);
    const options = readField({ name: "x", type: "choice", options: o.options }).options;
    const act = action("choice (onChange)", o.onChange);
    const few = options.length <= 4 && options.reduce((n, x) => n + x.label.length, 0) <= 32 && !options.some((x) => x.icon || x.color);
    const each = options.map((x) => el("button", { type: "button", className: few ? "" : "chip", "aria-pressed": String(x.value === o.value), onclick: () => run(() => act(x.value)) }, !few && x.color && !x.icon && el("i", { className: "dot", style: { "--tone": tone(x.color, "var(--accent)") } }), !few && x.icon && mark(x.icon), el("span", {}, x.label)));
    return el("div", { role: "group", "aria-label": o.label, className: "field" }, o.label && el("span", {}, o.label), el("div", { className: few ? "seg" : "chips" }, each));
  }
  function counter(given) {
    const o = read("counter", given, ["label", "value", "min", "max", "step", "unit", "onChange", "note"]);
    const act = action("counter (onChange)", o.onChange);
    const value = Number(o.value) || 0;
    const step = o.step || 1;
    const min = o.min === undefined ? 0 : o.min;
    const to = (n) => run(() => act(Math.round(clamp(n, min, o.max === undefined ? Infinity : o.max) * 1000) / 1000));
    return el("div", { className: "card count" },
      el("button", { type: "button", "aria-label": say("Moins : ", "Less: ") + (o.label || ""), disabled: value <= min, onclick: () => to(value - step) }, icon("minus")),
      el("div", { className: "mid" }, el("b", {}, number(value, 2)), el("span", {}, [o.unit, o.label, o.note].filter(Boolean).join(" · "))),
      el("button", { type: "button", className: "more", "aria-label": say("Plus : ", "More: ") + (o.label || ""), disabled: o.max !== undefined && value >= o.max, onclick: () => to(value + step) }, icon("plus")));
  }
  function progress(...given) {
    return el("div", { className: "card progs" }, given.flat().filter(Boolean).map((p) => {
      const o = read("progress", p, ["label", "value", "max", "color", "note"]);
      const share = clamp((asNumber(o.value) || 0) / (asNumber(o.max === undefined ? 1 : o.max) || 1), 0, 1);
      const bar = el("i", { className: share ? "" : "none", style: { "--tone": tone(o.color, "var(--accent)") } });
      grow(bar, "width", "progress" + o.label, "0%", share * 100 + "%");
      return el("div", { className: "prog" }, el("div", { className: "line" }, el("span", {}, o.label), el("span", {}, o.note === undefined ? percent(share, 1) : o.note)), el("div", { className: "track" }, bar));
    }));
  }

  // ── Graphiques ──
  const CYCLE = ["blue", "orange", "teal", "pink", "yellow", "purple", "green", "red"].map((name) => TONES[name]);
  function chart(given) {
    const o = read("chart", given, ["title", "type", "data", "unit", "format", "empty"]);
    const type = { bar: "bars", lines: "line", area: "line", pie: "donut", doughnut: "donut" }[o.type] || o.type || "bars";
    if (!["bars", "line", "donut"].includes(type)) fault("chart type : bars, line ou donut");
    const raw = list_(Array.isArray(o.data) || !o.data ? o.data : Object.entries(o.data).map(([label, value]) => ({ label, value })));
    const data = raw.map((d) => ({ label: String(d.label === undefined ? d.name || "" : d.label), value: asNumber(d.value), color: d.color }));
    if (data.some((d) => !Number.isFinite(d.value))) fault("chart : chaque point doit être { label, value } avec un nombre dans value");
    for (const d of data) if (!Number.isFinite(d.value)) d.value = 0;
    const format = typeof o.format === "function" ? o.format : (n) => number(n) + (o.unit ? " " + o.unit : "");
    const key = place + "/chart/" + (o.title || type);
    const head = (right) => (o.title || right) && el("div", { className: "said" }, el("h3", {}, o.title || ""), right);
    if (!data.length || (type !== "line" && !data.some((d) => d.value > 0)))
      return el("section", { className: "card" }, head(), el("p", { className: "text" }, o.empty || say("Le graphique apparaîtra avec tes premiers chiffres.", "The chart will appear with your first figures.")));
    const at = clamp(open.has(key) ? open.get(key) : data.length - 1, 0, data.length - 1);
    const out = el("output");
    const tell = (i) => out.replaceChildren(format(data[i].value), el("small", {}, " " + data[i].label));
    const summary = (o.title || "") + " : " + data.map((d) => d.label + " " + format(d.value)).join(", ");

    if (type === "donut") {
      const parts = data.filter((d) => d.value > 0).sort((a, b) => b.value - a.value);
      if (parts.length > 6) {
        const rest = parts.splice(5);
        parts.push({ label: say("Autres", "Others"), value: sum(rest, "value"), color: "gray" });
      }
      const total = sum(parts, "value");
      const round = 2 * Math.PI * 41;
      let from = 0;
      const tones = parts.map((d) => tone(d.color, CYCLE[data.findIndex((x) => x.label === d.label) % CYCLE.length] || TONES.gray));
      const gap = parts.length > 1 ? 2 : 0;
      const wheel = svg("svg", { viewBox: "0 0 100 100", class: "pie", "aria-hidden": "true" }, ...parts.map((d, i) => {
        const long = (d.value / total) * round;
        const arc = svg("circle", { cx: 50, cy: 50, r: 41, stroke: tones[i], "stroke-dasharray": Math.max(0.5, long - gap) + " " + round, "stroke-dashoffset": -from });
        from += long;
        return arc;
      }));
      return el("section", { className: "card" }, head(), el("div", { className: "donut" }, el("div", { className: "wheel" }, wheel, el("span", {}, format(total))), el("ul", { className: "legend" }, parts.map((d, i) => el("li", {}, el("i", { style: { "--tone": tones[i] } }), el("span", {}, d.label), el("b", {}, format(d.value)))))));
    }
    if (type === "line") {
      const values = data.map((d) => d.value);
      let low = Math.min(...values);
      let high = Math.max(...values);
      if (low >= 0 && low < high * 0.5) low = 0;
      const pad = (high - low) * 0.1 || 1;
      high += pad;
      if (low) low -= pad;
      const x = (i) => (data.length > 1 ? (i / (data.length - 1)) * 100 : 50);
      const y = (v) => 100 - ((v - low) / (high - low)) * 100;
      const path = data.length > 1 ? data.map((d, i) => (i ? "L" : "M") + x(i).toFixed(2) + " " + y(d.value).toFixed(2)).join(" ") : "M0 " + y(values[0]) + " L100 " + y(values[0]);
      const dot = el("i", { className: "point" });
      const bar = el("input", { type: "range", min: 0, max: Math.max(1, data.length - 1), step: 1, "aria-label": summary, "data-k": key, disabled: data.length < 2 });
      bar.value = at;
      const move = (i) => {
        dot.style.left = x(i) + "%";
        dot.style.top = y(values[i]) + "%";
        tell(i);
      };
      bar.oninput = () => (open.set(key, +bar.value), move(+bar.value));
      move(at);
      return el("section", { className: "card" }, head(out), el("div", { className: "plot" }, svg("svg", { viewBox: "0 0 100 100", preserveAspectRatio: "none", "aria-hidden": "true" }, svg("path", { class: "base", d: "M0 100H100" }), svg("path", { class: "area", d: path + " L100 100 L0 100 Z" }), svg("path", { class: "curve", d: path })), dot, bar),
        el("div", { className: "ends" }, el("span", {}, data[0].label), data.length > 2 && el("span", {}, data[Math.floor((data.length - 1) / 2)].label), data.length > 1 && el("span", {}, data[data.length - 1].label)));
    }
    const top = Math.max(...data.map((d) => d.value));
    const some = data.length > 10 ? Math.ceil(data.length / 6) : 1;
    const bars = el("div", { className: "bars" + (data.length > 14 ? " many" : ""), role: "group", "aria-label": o.title });
    bars.append(...data.map((d, i) => {
      const bar = el("i", { style: { "--tone": tone(d.color, "var(--accent)") } });
      grow(bar, "height", key + d.label + i, "0%", clamp(d.value / top, 0, 1) * 100 + "%");
      const one = el("button", { type: "button", "aria-label": d.label + " : " + format(d.value), "aria-pressed": String(i === at) }, el("div", { className: "tube" }, bar), el("span", {}, i % some === 0 || some === 1 ? d.label : " "));
      one.onclick = () => {
        open.set(key, i);
        [...bars.children].forEach((b, j) => b.setAttribute("aria-pressed", String(j === i)));
        tell(i);
      };
      return one;
    }));
    tell(at);
    return el("section", { className: "card" }, head(out), bars);
  }

  // ── Jours ──
  const DAYS = () => Array.from({ length: 7 }, (_, i) => asDate("2024-01-0" + (i + 1)).toLocaleDateString(lang, { weekday: "narrow" }));
  const worth = (days, day) => {
    const v = typeof days === "function" ? days(day) : Array.isArray(days) ? days.includes(day) : days && days[day];
    return v === true ? 1 : Number(v) || 0;
  };
  function calendar(given) {
    const o = read("calendar", given, ["title", "days", "onTap"]);
    const key = place + "/calendar/" + (o.title || "");
    const month = open.get(key) || monthOf();
    const first = month + "-01";
    const count = new Date(+month.slice(0, 4), +month.slice(5), 0).getDate();
    const all = Array.from({ length: count }, (_, i) => month + "-" + two(i + 1));
    const top = Math.max(1, ...all.map((d) => worth(o.days, d)));
    const turn = (n) => () => run(() => open.set(key, monthOf(addDays(first, n))));
    return el("section", { className: "card" }, o.title && el("h3", {}, o.title),
      el("div", { className: "month" }, el("button", { type: "button", "aria-label": say("Mois d’avant", "Previous month"), onclick: turn(-1) }, icon("chevron-left")), el("span", {}, date(month)), el("button", { type: "button", "aria-label": say("Mois d’après", "Next month"), disabled: month >= monthOf(), onclick: turn(32) }, icon("chevron-right"))),
      el("div", { className: "days" }, DAYS().map((d) => el("span", { "aria-hidden": "true" }, d)), all.map((day, i) => {
        const v = worth(o.days, day);
        const later = day > today();
        const node = el("button", { type: "button", className: "day" + (v ? " on" : "") + (day === today() ? " today" : "") + (later ? " later" : ""), disabled: !o.onTap || later, "aria-label": date(day, "long") + (v ? " ✓" : ""), style: { "--full": v ? String(0.45 + (0.55 * v) / top) : "0" }, onclick: () => run(() => o.onTap(day)) }, el("i"), String(i + 1));
        if (!i) node.style.gridColumnStart = ((asDate(first).getDay() + 6) % 7) + 1;
        return node;
      })));
  }
  function week(given) {
    const o = read("week", given, ["title", "days", "onTap"]);
    const start = weekStart();
    const names = DAYS();
    return el("section", { className: "card" }, o.title && el("h3", {}, o.title), el("div", { className: "week" }, names.map((name, i) => {
      const day = addDays(start, i);
      const on = worth(o.days, day) > 0;
      const can = o.onTap && day <= today();
      return el(can ? "button" : "div", { type: can ? "button" : undefined, className: (on ? "on" : "") + (day === today() ? " now" : ""), "aria-label": can ? date(day, "long") : undefined, "aria-pressed": can ? String(on) : undefined, onclick: can ? () => run(() => o.onTap(day)) : undefined }, el("i", {}, icon("check")), el("span", {}, name));
    })));
  }

  // ── Le temps ──
  const clocks = new Map();
  let sound = null;
  function beep() {
    try {
      sound = sound || new AudioContext();
      [0, 0.18, 0.36].forEach((at) => {
        const note = sound.createOscillator();
        const gain = sound.createGain();
        note.frequency.value = 880;
        gain.gain.setValueAtTime(0.0001, sound.currentTime + at);
        gain.gain.exponentialRampToValueAtTime(0.25, sound.currentTime + at + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, sound.currentTime + at + 0.16);
        note.connect(gain).connect(sound.destination);
        note.start(sound.currentTime + at);
        note.stop(sound.currentTime + at + 0.17);
      });
    } catch {}
  }
  const asClock = (seconds) => {
    const s = Math.max(0, Math.ceil(seconds));
    return (s >= 3600 ? Math.floor(s / 3600) + ":" + two(Math.floor(s / 60) % 60) : Math.floor(s / 60)) + ":" + two(s % 60);
  };
  function timer(given) {
    const o = read("timer", given, ["label", "minutes", "seconds", "onDone", "up", "onStop"]);
    const total = (asNumber(o.minutes) || 0) * 60 + (asNumber(o.seconds) || 0);
    const up = !!o.up || !total;
    const key = place + "/timer/" + (up ? "up" : "") + (o.label || "");
    let c = clocks.get(key);
    if (!c || (c.total !== total && !c.since)) clocks.set(key, (c = { total, spent: 0, since: 0 }));
    c.done = o.onDone;
    c.up = up;
    const spent = () => c.spent + (c.since ? (Date.now() - c.since) / 1000 : 0);
    const { track, bar, at } = ring(1, "", 7);
    const face = el("b");
    c.paint = () => {
      const s = spent();
      face.textContent = up ? asClock(Math.floor(s)) : asClock(c.total - s);
      bar.style.strokeDashoffset = at(up ? (s % 60) / 60 : 1 - s / c.total);
      bar.style.visibility = (up ? s > 0 : s < c.total) ? "" : "hidden";
      if (!up && c.since && s >= c.total) {
        c.since = c.spent = 0;
        beep();
        run(() => c.done && c.done());
      }
    };
    c.paint();
    const toggle = () => {
      if (c.since) {
        c.spent = spent();
        c.since = 0;
      } else {
        c.since = Date.now();
        try {
          sound = sound || new AudioContext();
        } catch {}
      }
    };
    const stop = () => {
      const s = Math.round(spent());
      c.spent = c.since = 0;
      if (s && o.onStop) o.onStop(s);
    };
    return el("section", { className: "card clock" }, el("div", { className: "face" }, track, el("div", {}, face, o.label && el("span", {}, o.label))),
      el("div", { className: "keys" }, button(c.since ? say("Pause", "Pause") : c.spent ? say("Reprendre", "Resume") : say("Démarrer", "Start"), toggle, { style: "main", icon: c.since ? "pause" : "play" }), (c.since || c.spent > 0) && button(o.onStop ? say("Terminer", "Finish") : say("Arrêter", "Reset"), stop, { icon: o.onStop ? "check" : "rotate-ccw" })));
  }
  setInterval(() => {
    for (const c of clocks.values()) if (c.since && c.paint) c.paint();
  }, 200);
  // Quelque chose de régulier ou d'un peu plus tard, dessiné tout seul. Renvoie de quoi l'arrêter.
  function every(seconds, fn) {
    const id = setInterval(() => run(action("every", fn)), Math.max(50, seconds * 1000));
    return () => clearInterval(id);
  }
  function after(seconds, fn) {
    const id = setTimeout(() => run(action("after", fn)), Math.max(0, seconds * 1000));
    return () => clearTimeout(id);
  }

  // ── Quiz ──
  // Tout y est : le tirage, les réponses mélangées, la correction, le score, le record et les erreurs à revoir.
  const quizzes = new Map();
  function quiz(given) {
    const o = read("quiz", given, ["title", "questions", "count", "onEnd"]);
    const key = "quiz" + (o.title ? " " + o.title : "");
    const all = list_(o.questions).map((q) => {
      const x = read("une question de quiz", q, ["question", "answer", "options", "note"]);
      const options = list_(x.options).map(String);
      const right = typeof x.answer === "number" && options.length && !options.includes(String(x.answer)) ? options[x.answer] : x.answer === undefined ? "" : String(x.answer);
      if (!x.question || !right) fault("quiz : chaque question doit être { question, answer }, et options si tu veux choisir les mauvaises réponses");
      return { question: String(x.question || ""), right: right || "", options, note: x.note };
    });
    if (all.length < 4) {
      fault("quiz : il faut au moins 4 questions, et plutôt 20");
      return empty(say("Pas encore assez de questions.", "Not enough questions yet."));
    }
    const kept = (state && state[key]) || { best: 0, played: 0 };
    const keep = (value) => state && (state[key] = value);
    const count = Math.min(o.count || 10, all.length);
    const start = () => {
      const others = (q) => shuffle([...new Set(all.map((x) => x.right))].filter((x) => x !== q.right)).slice(0, 3);
      const asked = shuffle(all).slice(0, count).map((q) => ({ ...q, options: shuffle([...new Set([q.right, ...(q.options.length > 1 ? q.options : others(q))])]) }));
      quizzes.set(key, { asked, at: 0, score: 0, said: null, missed: [] });
    };
    const g = quizzes.get(key);
    if (!g)
      return el("div", { className: "stack" },
        hero({ label: kept.played ? say("Ton record", "Your best") : o.title || say("Prêt ?", "Ready?"), value: kept.played ? kept.best + " / " + count : count + " questions", note: kept.played ? kept.played + say(kept.played > 1 ? " parties jouées" : " partie jouée", " played") : say("Tirées au hasard parmi ", "Picked at random from ") + all.length, icon: kept.played ? "trophy" : "sparkles" }),
        button(kept.played ? say("Rejouer", "Play again") : say("Commencer", "Start"), start, { style: "main", icon: "play" }));
    if (g.at >= g.asked.length)
      return el("div", { className: "stack" },
        hero({ label: g.record ? say("Nouveau record !", "New best!") : say("Ton score", "Your score"), value: g.score + " / " + g.asked.length, note: g.record ? "" : say("Ton record : ", "Your best: ") + kept.best, progress: g.score / g.asked.length }),
        button(say("Rejouer", "Play again"), start, { style: "main", icon: "rotate-ccw" }),
        g.missed.length > 0 && list({ title: say("À revoir", "To review"), items: g.missed, show: (q) => ({ title: q.right, note: q.question, icon: "x", color: "red" }) }));
    const q = g.asked[g.at];
    const last = g.at === g.asked.length - 1;
    const answer = (x) => {
      g.said = x;
      if (x === q.right) g.score++;
      else g.missed.push(q);
    };
    const next = () => {
      g.at++;
      g.said = null;
      if (g.at < g.asked.length) return;
      g.record = g.score > kept.best;
      keep({ best: Math.max(g.score, kept.best), played: kept.played + 1 });
      if (g.record) confetti();
      if (typeof o.onEnd === "function") o.onEnd(g.score, g.asked.length);
    };
    return el("div", { className: "stack" },
      progress({ label: "Question " + (g.at + 1) + say(" sur ", " of ") + g.asked.length, value: g.at + (g.said === null ? 0 : 1), max: g.asked.length, note: g.score + say(g.score > 1 ? " bonnes" : " bonne", " right") }),
      el("div", { className: "asked" }, text(q.question, "big")),
      el("div", { className: "answers" }, q.options.map((x) => {
        const mark = g.said === null ? "" : x === q.right ? " right" : x === g.said ? " wrong" : "";
        return el("button", { type: "button", className: "answer" + mark, disabled: g.said !== null, onclick: () => run(() => answer(x)) }, el("span", {}, x), mark && icon(mark === " right" ? "check" : "x"));
      })),
      g.said !== null && q.note && text(q.note),
      g.said !== null && button(last ? say("Voir mon score", "See my score") : say("Question suivante", "Next question"), next, { style: "main", icon: "arrow-right" }));
  }

  // ── Jeux ──
  const WAYS = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", a: "left", q: "left", d: "right", w: "up", z: "up", s: "down" };
  let steer = null;
  addEventListener("keydown", (event) => {
    if (!steer || !steer.node.isConnected || sheets.length || event.target.closest("input, textarea, select")) return;
    const way = WAYS[event.key] || (event.key.length === 1 && WAYS[event.key.toLowerCase()]);
    if (!way) return;
    event.preventDefault();
    steer.go(way);
  });
  function swipes(node, go) {
    let from = null;
    node.classList.add("swipe");
    node.addEventListener("pointerdown", (e) => (from = [e.clientX, e.clientY]));
    node.addEventListener("pointermove", (e) => {
      if (!from) return;
      const x = e.clientX - from[0];
      const y = e.clientY - from[1];
      if (Math.max(Math.abs(x), Math.abs(y)) < 28) return;
      from = null;
      go(Math.abs(x) > Math.abs(y) ? (x > 0 ? "right" : "left") : y > 0 ? "down" : "up");
    });
    node.addEventListener("pointercancel", () => (from = null));
    steer = { node, go };
  }
  function board(given) {
    const o = read("board", given, ["cols", "rows", "cell", "onTap", "onDirection", "gap"]);
    const cols = clamp(Math.round(o.cols) || 3, 1, 20);
    const rows = clamp(Math.round(o.rows) || cols, 1, 24);
    const cell = action("board (cell)", o.cell);
    const node = el("div", { className: "board", style: { gridTemplateColumns: "repeat(" + cols + ", minmax(0, 1fr))", gap: (o.gap === undefined ? (cols > 8 ? 3 : 6) : o.gap) + "px", "--size": cols > 8 ? "15px" : cols > 5 ? "20px" : cols > 3 ? "26px" : "40px", "--round": cols > 8 ? "6px" : cols > 5 ? "10px" : "18px" } });
    for (let i = 0; i < cols * rows; i++) {
      const x = i % cols;
      const y = Math.floor(i / cols);
      const back = cell(x, y, i);
      const v = read("board cell", back && typeof back === "object" ? back : { text: back }, ["text", "icon", "color", "faded", "hidden", "disabled", "label"]);
      const words = v.text === null || v.text === undefined || v.text === false ? "" : String(v.text);
      const seen = place + "/cell/" + i;
      const looks = words + (v.icon || "");
      const flip = was.has(seen) && was.get(seen) !== looks && looks;
      was.set(seen, looks);
      node.append(el(o.onTap ? "button" : "div", { type: o.onTap ? "button" : undefined, className: "cell" + (v.color ? " toned" : "") + (v.faded ? " faded" : "") + (v.hidden ? " gone" : "") + (flip ? " flip" : ""), style: v.color ? { "--tone": tone(v.color, "var(--accent)") } : undefined, disabled: o.onTap && v.disabled ? true : undefined, "aria-label": o.onTap ? (v.label || words || say("Case", "Cell")) + " " + (x + 1) + "," + (y + 1) : undefined, onclick: o.onTap ? () => run(() => o.onTap(x, y, i)) : undefined }, v.icon ? mark(v.icon) : words));
    }
    if (o.onDirection) swipes(node, (way) => run(() => o.onDirection(way)));
    return o.onDirection ? el("div", { className: "stack" }, node, pad((way) => run(() => o.onDirection(way)))) : node;
  }
  const pad = (go) =>
    el("div", { className: "pad" }, [["up", "Haut", "Up"], ["left", "Gauche", "Left"], ["down", "Bas", "Down"], ["right", "Droite", "Right"]].map(([way, fr, en]) => {
      const key = el("button", { type: "button", "data-go": way, "aria-label": say(fr, en) }, icon("arrow-" + way));
      key.onpointerdown = (e) => (e.preventDefault(), go(way));
      key.onclick = (e) => e.detail === 0 && go(way);
      return key;
    }));
  // Un jeu animé : une toile qui vit d'un dessin à l'autre, et un temps qui ne dépend pas de l'écran.
  const games = new Map();
  function game(given) {
    const o = read("game", given, ["width", "height", "update", "draw", "onTap", "onDirection", "pad", "playing"]);
    const key = place + "/game";
    let g = games.get(key);
    if (!g) {
      const canvas = el("canvas", { className: "game", tabIndex: 0, role: "img", "aria-label": spec ? spec.title : "" });
      games.set(key, (g = { canvas, input: { left: false, right: false, up: false, down: false, pressed: false, x: 0, y: 0 } }));
      const place_ = (e) => {
        const box = canvas.getBoundingClientRect();
        g.input.x = ((e.clientX - box.left) / box.width) * g.o.width;
        g.input.y = ((e.clientY - box.top) / box.height) * g.o.height;
      };
      canvas.addEventListener("pointerdown", (e) => {
        place_(e);
        g.input.pressed = true;
        if (g.o.onTap) run(() => g.o.onTap(g.input.x, g.input.y));
      });
      canvas.addEventListener("pointermove", place_);
      addEventListener("pointerup", () => (g.input.pressed = false));
      const hold = (down) => (e) => {
        const way = WAYS[e.key];
        if (way) g.input[way] = down;
        if (e.key === " " && canvas.isConnected && !e.target.closest("button, input, textarea")) {
          e.preventDefault();
          if (down && !e.repeat && g.o.onTap) run(() => g.o.onTap(g.input.x, g.input.y));
        }
      };
      addEventListener("keydown", hold(true));
      addEventListener("keyup", hold(false));
      swipes(canvas, (way) => g.o.onDirection && run(() => g.o.onDirection(way)));
      const look = getComputedStyle(document.documentElement);
      let last = 0;
      const frame = (time) => {
        requestAnimationFrame(frame);
        if (!canvas.isConnected) return void (last = 0);
        const dt = Math.min(0.05, last ? (time - last) / 1000 : 0);
        last = time;
        const { width, height } = g.o;
        const sharp = Math.min(2, devicePixelRatio || 1);
        if (canvas.width !== width * sharp || canvas.height !== height * sharp) {
          canvas.width = width * sharp;
          canvas.height = height * sharp;
        }
        const ctx = canvas.getContext("2d");
        ctx.setTransform(sharp, 0, 0, sharp, 0, 0);
        ctx.clearRect(0, 0, width, height);
        const colors = { ...TONES };
        for (const name of ["ink", "soft", "accent", "card", "line", "page", "dark"]) colors[name] = look.getPropertyValue("--" + name).trim();
        try {
          if (g.o.playing !== false && !sheets.length && g.o.update) g.o.update(dt, g.input);
          ctx.save();
          g.o.draw(ctx, colors, g.input);
          ctx.restore();
        } catch (error) {
          if (g.failed !== error.message) reportError(error);
          g.failed = error.message;
        }
        // Le score a changé pendant le jeu : l'écran autour suit.
        const now = state ? JSON.stringify(state) : "";
        if (now !== g.seen) {
          const first = g.seen === undefined;
          g.seen = now;
          if (!first) {
            saveSoon();
            draw();
          }
        }
      };
      requestAnimationFrame(frame);
    }
    g.o = { ...o, width: o.width || 360, height: o.height || 440, draw: action("game (draw)", o.draw) };
    g.canvas.style.aspectRatio = g.o.width + " / " + g.o.height;
    steer = { node: g.canvas, go: (way) => g.o.onDirection && run(() => g.o.onDirection(way)) };
    if (!o.onDirection && !o.pad) return g.canvas;
    const keys = pad((way) => o.onDirection && run(() => g.o.onDirection(way)));
    for (const b of keys.children) {
      b.addEventListener("pointerdown", () => (g.input[b.dataset.go] = true));
      for (const end of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(end, () => (g.input[b.dataset.go] = false));
    }
    return el("div", { className: "stack" }, g.canvas, keys);
  }

  // ── Par-dessus l'écran ──
  function sheet(given, show) {
    if (typeof given === "string") given = { title: given, show };
    const o = read("sheet", given, ["title", "show"]);
    // Ouvert en dessinant, il se rouvrirait à chaque geste, sans fin.
    if (busy) return fault("sheet et ask s'appellent dans un geste (onClick, onTap…), jamais dans show");
    const body = el("div", { className: "stack" });
    const box = el("dialog", { "aria-label": o.title }, el("div", { className: "head" }, el("h2", {}, o.title || ""), el("button", { type: "button", "aria-label": say("Fermer", "Close"), onclick: () => (closeSheet(), refresh()) }, icon("x"))), body);
    const it = { box, body, key: "d" + sheets.length + "/" + (o.title || ""), show: typeof o.show === "function" ? o.show : () => o.show };
    for (const key of drafts.keys()) if (key.startsWith(it.key)) drafts.delete(key);
    box.addEventListener("cancel", (e) => (e.preventDefault(), closeSheet(), refresh()));
    box.addEventListener("pointerdown", (e) => e.target === box && e.offsetY < 0 && (closeSheet(), refresh()));
    sheets.push(it);
    document.body.append(box);
    fill(body, it.key, it.show);
    box.showModal();
    const field = body.querySelector("input:not([type=radio]):not([type=checkbox]):not([type=date]), textarea");
    if (field) field.focus();
  }
  function closeSheet(all) {
    do {
      const it = sheets.pop();
      if (!it) return;
      it.box.close();
      it.box.remove();
    } while (all);
  }
  // Une vraie question avant un geste qu'on ne peut pas défaire.
  function ask(question, onYes, label) {
    sheet({ title: question, show: () => buttons(button(say("Annuler", "Cancel"), () => closeSheet()), button(label || say("Oui", "Yes"), () => {
      closeSheet();
      return onYes();
    }, { style: "danger" })) });
  }
  let toasted = 0;
  function toast(words, given) {
    const o = read("toast", given || {}, ["button", "onClick"]);
    document.querySelectorAll(".toast").forEach((t) => t.remove());
    clearTimeout(toasted);
    const node = el("div", { className: "toast", role: "status", popover: "manual" }, el("span", {}, words), o.button && el("button", { type: "button", onclick: () => (node.remove(), run(action("toast", o.onClick))) }, o.button));
    document.body.append(node);
    if (node.showPopover) node.showPopover();
    toasted = setTimeout(() => node.remove(), o.button ? 6000 : 3000);
  }
  function confetti() {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const canvas = el("canvas", { className: "confetti", popover: "manual", "aria-hidden": "true" });
    document.body.append(canvas);
    if (canvas.showPopover) canvas.showPopover();
    canvas.width = innerWidth;
    canvas.height = innerHeight;
    const ctx = canvas.getContext("2d");
    const bits = Array.from({ length: 90 }, (_, i) => ({ x: innerWidth / 2, y: innerHeight * 0.45, vx: (Math.random() - 0.5) * 13, vy: -6 - Math.random() * 11, turn: Math.random() * 6, color: CYCLE[i % CYCLE.length] }));
    let n = 0;
    const step = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const b of bits) {
        b.x += b.vx;
        b.y += b.vy += 0.42;
        b.turn += 0.2;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.turn);
        ctx.fillStyle = b.color;
        ctx.fillRect(-4, -6, 8, 12 * Math.abs(Math.cos(b.turn)));
        ctx.restore();
      }
      if (++n < 110) requestAnimationFrame(step);
      else canvas.remove();
    };
    step();
  }

  const KIT = {
    remember, app, go, redraw: refresh, remove,
    hero, stats, text, title, card, row, button, buttons, empty, list, form, choice, counter, progress, chart, calendar, week, timer, every, after, quiz, board, game, sheet, closeSheet, ask, toast, confetti, beep, el, svg, icon,
    number, money, percent, date, duration, today, now, addDays, daysBetween, lastDays, monthOf, weekStart, sum, average, sortBy, groupBy, streak, random, shuffle, pick, newId,
  };
  for (const [name, value] of Object.entries(KIT)) Object.defineProperty(window, name, { value, writable: true, configurable: true });
})();
`.trim();

// Ce que le code d'une app peut appeler : lu dans le kit lui-même, pour ne jamais mentir.
export const WORDS = [...KIT.slice(KIT.indexOf("const KIT = {")).split("};")[0].matchAll(/[A-Za-z]+(?=[,:])/g)].map((m) => m[0]).filter((word) => word !== "refresh");
