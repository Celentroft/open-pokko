"use client";

import { createContext, useContext, useState } from "react";
import { HoverCard as HoverCardPrimitive } from "radix-ui";
import { ArrowUpRight, BookOpenCheck, Check, ChevronDown, Clock, Link2, ListTree } from "lucide-react";
import { copyText } from "@/components/ui/feedback";
import { language, t } from "@/lib/i18n";
import { destination, isBareLink, knownSite, shortLink } from "@/lib/links";
import { cn } from "@/lib/utils";

// Ce que montrent d'eux-mêmes les outils web (lib/server/web.ts) : les résultats de web_search,
// la page lue par read_page, et un aperçu au survol des liens d'une réponse.
// Aucune image ni icône de site n'est chargée : la carte ne contacte jamais un serveur tiers.

type Result = { title: string; url: string; excerpt: string; date?: string };
type Page = { url: string; title: string; site: string; description: string; headings: { level: number; text: string }[]; excerpt: string; words: number; read: number };

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};
const pathOf = (url: string) => {
  try {
    const { pathname } = new URL(url);
    return decodeURIComponent(pathname).split("/").filter(Boolean).slice(0, 3);
  } catch {
    return [];
  }
};

// Le site en pastille : son icône, servie par Open-Pokko (/api/favicon), sinon son initiale
// sur une couleur tirée de son nom (toujours la même pour un site).
const HUES = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];
// `safe` : affichée sans que personne n'ait rien demandé, elle ne charge que l'icône d'un site connu.
export function SiteMark({ url, size = 30, safe }: { url: string; size?: number; safe?: boolean }) {
  const host = safe ? (knownSite(url) ?? hostOf(url)) : hostOf(url);
  const [icon, setIcon] = useState<"loading" | "ok" | "none">(safe && !knownSite(url) ? "none" : "loading");
  const name = host.split(".").at(-2) ?? host;
  let hash = 0;
  for (const c of host) hash = (hash * 31 + c.charCodeAt(0)) | 0;
  const color = HUES[Math.abs(hash) % HUES.length];
  return (
    <span
      className={cn("relative grid shrink-0 place-items-center overflow-hidden font-semibold uppercase transition-colors duration-300", size < 18 ? "rounded-[4px]" : "rounded-[9px]")}
      style={{ width: size, height: size, fontSize: size * 0.42, color, background: icon === "ok" ? "#fff" : `color-mix(in oklab, ${color} 16%, transparent)` }}
      aria-hidden
    >
      {icon !== "ok" && (name[0] ?? "?")}
      {icon !== "none" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/favicon?host=${encodeURIComponent(host)}`}
          alt=""
          loading="lazy"
          onLoad={(e) => setIcon(e.currentTarget.naturalWidth > 1 ? "ok" : "none")}
          onError={() => setIcon("none")}
          className={cn("absolute inset-0 m-auto object-contain transition-[opacity,transform] duration-300", icon === "ok" ? "scale-100 opacity-100" : "scale-75 opacity-0")}
          style={{ width: size < 18 ? size : size * 0.6, height: size < 18 ? size : size * 0.6 }}
        />
      )}
    </span>
  );
}

function Crumbs({ url }: { url: string }) {
  return (
    <span className="flex min-w-0 items-center gap-1 text-micro text-ink-3">
      <span className="shrink-0 font-medium text-ink-2">{hostOf(url)}</span>
      {pathOf(url).map((part, i) => (
        <span key={i} className="min-w-0 truncate">› {part}</span>
      ))}
    </span>
  );
}

function ago(date?: string) {
  const time = date ? Date.parse(date) : NaN;
  if (Number.isNaN(time)) return "";
  const days = Math.round((time - Date.now()) / 86_400_000);
  const format = new Intl.RelativeTimeFormat(language(), { numeric: "auto" });
  if (Math.abs(days) < 1) return format.format(Math.round((time - Date.now()) / 3_600_000), "hour");
  if (Math.abs(days) < 31) return format.format(days, "day");
  if (Math.abs(days) < 365) return format.format(Math.round(days / 30), "month");
  return format.format(Math.round(days / 365), "year");
}

function useCopied() {
  const [copied, setCopied] = useState(false);
  const copy = async (text: string) => {
    if (await copyText(text)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    }
  };
  return [copied, copy] as const;
}

function CopyLink({ url, className }: { url: string; className?: string }) {
  const [copied, copy] = useCopied();
  return (
    <button type="button" onClick={() => copy(url)} aria-label={copied ? t("Lien copié") : t("Copier le lien")} title={copied ? t("Lien copié") : t("Copier le lien")} className={cn("tap grid size-7 shrink-0 place-items-center rounded-full text-ink-3 transition-colors hover:bg-hover-2 hover:text-ink", className)}>
      {copied ? <Check size={14} className="wx-in text-success" /> : <Link2 size={14} />}
    </button>
  );
}

const SHOWN = 4;

export function SearchCard({ search, read }: { search: { query: string; results: Result[] }; read?: Set<string> }) {
  const [opened, setOpened] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  const [site, setSite] = useState<string | null>(null);
  const results = search.results ?? [];
  if (!results.length) return null;
  const hosts = [...new Set(results.map((r) => hostOf(r.url)))];
  const filtered = site ? results.filter((r) => hostOf(r.url) === site) : results;
  const shown = all || site ? filtered : filtered.slice(0, SHOWN);
  const readCount = results.filter((r) => read?.has(r.url)).length;
  return (
    <figure className="my-1.5 w-full overflow-hidden rounded-card border border-border bg-surface" style={{ animation: "fade-up 320ms var(--ease-out) both" }}>
      <div className="px-4 pb-2.5 pt-3.5">
        <div className="text-ui font-semibold">{t("Sur le web")}</div>
        <div className="truncate text-caption text-ink-3">
          {t("« {0} » {1}", search.query, `· ${results.length > 1 ? t("{0} résultats", results.length) : t("1 résultat")}`)}
          {readCount > 0 && <> · {readCount > 1 ? t("{0} pages lues", readCount) : t("1 page lue")}</>}
        </div>
        {hosts.length >= 2 && hosts.length < results.length && (
          <div className="-mx-1 mt-2 flex gap-1 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label={t("Sites")}>
            {[null, ...hosts].map((h) => (
              <button
                key={h ?? "*"}
                type="button"
                aria-pressed={site === h}
                onClick={() => (setSite(h), setOpened(null))}
                className={cn("tap flex h-6 shrink-0 items-center gap-1.5 rounded-full border px-2 text-micro transition-colors", site === h ? "border-transparent bg-foreground text-background" : "border-border text-ink-2 hover:bg-accent")}
              >
                {h ? <><SiteMark url={`https://${h}`} size={13} />{h}</> : t("Tous")}
              </button>
            ))}
          </div>
        )}
      </div>
      <ol className="border-t border-border">
        {shown.map((r, i) => {
          const open = opened === i;
          const done = read?.has(r.url);
          const when = ago(r.date);
          return (
            <li key={`${site}${r.url}`} className={cn("card-rise group/row border-b border-border last:border-b-0 transition-colors", open ? "bg-accent/30" : "hover:bg-accent/20")} style={{ animationDelay: `${i * 45}ms` }}>
              <div className="flex items-start gap-3 px-4 py-2.5">
                <SiteMark url={r.url} />
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-2">
                    <Crumbs url={r.url} />
                    {when && <span className="shrink-0 text-micro text-ink-3">· {when}</span>}
                    {done && (
                      <span className="wx-in ml-auto inline-flex shrink-0 items-center gap-1 rounded-full bg-brand/15 px-1.5 text-micro font-medium text-brand">
                        <BookOpenCheck size={11} aria-hidden /> {t("Lue")}
                      </span>
                    )}
                  </div>
                  <a href={r.url} target="_blank" rel="noreferrer" className="group/link mt-0.5 flex min-w-0 items-start gap-1 font-medium leading-snug hover:underline">
                    <span className="min-w-0">{r.title || hostOf(r.url)}</span>
                    <ArrowUpRight size={14} className="mt-0.5 shrink-0 text-ink-3 opacity-0 transition-[opacity,transform] group-hover/link:-translate-y-0.5 group-hover/link:translate-x-0.5 group-hover/link:opacity-100" aria-hidden />
                  </a>
                  {r.excerpt && (
                    <button type="button" onClick={() => setOpened(open ? null : i)} aria-expanded={open} className="mt-0.5 block w-full text-left touch:py-1.5">
                      <span className={cn("block text-caption leading-relaxed text-ink-2", !open && "line-clamp-1")}>{r.excerpt}</span>
                    </button>
                  )}
                </div>
                <CopyLink url={r.url} className="-mr-1.5 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/row:opacity-100 focus-visible:opacity-100" />
              </div>
            </li>
          );
        })}
      </ol>
      {!site && filtered.length > SHOWN && (
        <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className="flex w-full items-center justify-center gap-1 border-t border-border py-2 text-caption font-medium text-ink-2 transition-colors hover:bg-accent hover:text-foreground">
          {all ? t("Moins") : t("Voir les {0} autres", filtered.length - SHOWN)}
          <ChevronDown size={13} className={cn("transition-transform duration-300", all && "rotate-180")} aria-hidden />
        </button>
      )}
    </figure>
  );
}

// La page lue : son site, son résumé, la part lue par le Pok et son sommaire.
export function PageCard({ page }: { page: Page }) {
  const [outline, setOutline] = useState(false);
  const minutes = Math.max(1, Math.round(page.words / 220));
  const percent = Math.round(page.read * 100);
  const headings = page.headings ?? [];
  return (
    <figure className="group/page my-1.5 w-full max-w-lg overflow-hidden rounded-card border border-border bg-surface transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-raised" style={{ animation: "fade-up 320ms var(--ease-out) both" }}>
      <div className="flex items-start gap-3 p-3.5 pb-3">
        <SiteMark url={page.url} size={36} />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1.5 text-micro text-ink-3">
            {page.site && <span className="shrink-0 font-medium text-ink-2">{page.site}</span>}
            <span className="min-w-0 truncate">{page.site ? `· ${hostOf(page.url)}` : <Crumbs url={page.url} />}</span>
          </div>
          <a href={page.url} target="_blank" rel="noreferrer" className="mt-0.5 line-clamp-2 font-semibold leading-snug hover:underline">
            {page.title || hostOf(page.url)}
          </a>
          {(page.description || page.excerpt) && <p className="mt-1 line-clamp-3 text-caption leading-relaxed text-ink-2">{page.description || page.excerpt}</p>}
        </div>
      </div>
      {/* La part de la page lue par le Pok : pleine si elle tient en entier, sinon le début seulement. */}
      <div className="px-3.5">
        <div className="h-1 overflow-hidden rounded-full bg-border-strong" role="meter" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={t("Part lue")}>
          <div className="table-bar h-full rounded-full bg-brand" style={{ width: `${percent}%`, animationDuration: "900ms" }} />
        </div>
        <div className="mt-1.5 flex items-center gap-1.5 text-micro tabular-nums text-ink-3">
          <Clock size={11} aria-hidden />
          {t("{0} min de lecture", minutes)} · {percent >= 100 ? t("Lue en entier") : t("Lue à {0} %", percent)}
        </div>
      </div>
      {headings.length > 0 && (
        <div className="mt-2 border-t border-border">
          <button type="button" onClick={() => setOutline(!outline)} aria-expanded={outline} className="flex w-full items-center gap-2 px-3.5 py-2 text-caption font-medium text-ink-2 transition-colors hover:bg-accent hover:text-foreground">
            <ListTree size={14} aria-hidden /> {t("Sommaire")} <span className="tabular-nums text-ink-3">{headings.length}</span>
            <ChevronDown size={13} className={cn("ml-auto transition-transform duration-300", outline && "rotate-180")} aria-hidden />
          </button>
          <div className={cn("grid transition-[grid-template-rows] duration-300", outline ? "grid-rows-[1fr]" : "grid-rows-[0fr]")} inert={!outline}>
            <ol className="min-h-0 overflow-hidden">
              {headings.map((h, i) => (
                <li key={i} className={cn("flex items-center gap-2 py-1 pr-3.5 text-caption text-ink-2", h.level > 2 ? "pl-9" : "pl-5", outline && "card-rise")} style={{ animationDelay: `${i * 30}ms` }}>
                  <i className={cn("size-1.5 shrink-0 rounded-full", h.level > 2 ? "bg-border-strong" : "bg-brand")} aria-hidden />
                  <span className="min-w-0 truncate">{h.text}</span>
                </li>
              ))}
              <li className="h-1.5" aria-hidden />
            </ol>
          </div>
        </div>
      )}
      <div className="flex items-center gap-1 border-t border-border px-2 py-1.5">
        <a href={page.url} target="_blank" rel="noreferrer" className="tap flex h-7 items-center gap-1 rounded-full px-2.5 text-caption font-medium transition-colors hover:bg-accent">
          {t("Ouvrir la page")} <ArrowUpRight size={13} className="transition-transform group-hover/page:-translate-y-0.5 group-hover/page:translate-x-0.5" aria-hidden />
        </a>
        <CopyLink url={page.url} className="ml-auto" />
      </div>
    </figure>
  );
}

// Les titres connus des pages d'une réponse (résultats, pages lues), pour l'aperçu de ses liens.
export const LinkTitles = createContext<Map<string, string>>(new Map());

const clip = (path: string) => (path.length > 24 ? `${path.slice(0, 23)}…` : path);

// Un lien seul sur sa ligne : ce qu'il ouvre, le site où il mène, et toute la carte se clique.
function LinkCard({ href, title }: { href: string; title?: string }) {
  const { host, rest } = shortLink(href);
  return (
    <span className="link-card">
      <a href={href} target="_blank" rel="noreferrer" title={destination(href)}>
        <SiteMark key={knownSite(href) ?? host} url={destination(href)} size={34} safe />
        <span className="link-card-text">
          <span className="link-card-title">{title || host}</span>
          <span className="link-card-site">{title ? host : rest || t("Ouvrir")}</span>
        </span>
        <ArrowUpRight size={16} className="link-card-arrow" aria-hidden />
      </a>
      <CopyLink url={href} className="link-card-copy" />
    </span>
  );
}

// Un lien d'une réponse : au survol, une petite fiche (site, titre s'il est connu, chemin, copier).
export function WebLink({ href, children, "data-card": card, ...props }: { "data-card"?: string; href?: string; children?: React.ReactNode; [key: string]: any }) {
  const titles = useContext(LinkTitles);
  const [copied, copy] = useCopied();
  if (!href || !/^https?:\/\//i.test(href)) return <a href={href} {...props} target="_blank" rel="noreferrer">{children}</a>;
  const real = destination(href);
  const title = titles.get(href) ?? titles.get(href.replace(/\/$/, "")) ?? titles.get(real);
  const label = Array.isArray(children) ? children.join("") : children;
  const short = typeof label === "string" && isBareLink(label) ? shortLink(href) : null;
  if (card) return <LinkCard href={href} title={card === "auto" ? title : card} />;
  return (
    <HoverCardPrimitive.Root openDelay={250} closeDelay={120}>
      <HoverCardPrimitive.Trigger asChild>
        <a href={href} {...props} target="_blank" rel="noreferrer">{short ? <>{short.host}{clip(short.rest)}</> : children}</a>
      </HoverCardPrimitive.Trigger>
      <HoverCardPrimitive.Portal>
        <HoverCardPrimitive.Content side="top" sideOffset={6} collisionPadding={12} className="z-50 w-72 rounded-card border border-border bg-popover p-3 text-popover-foreground shadow-raised data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95">
          <div className="flex items-start gap-2.5">
            <SiteMark url={real} size={28} />
            <div className="min-w-0 flex-1">
              <Crumbs url={real} />
              {title && <div className="mt-0.5 line-clamp-2 text-caption font-medium leading-snug">{title}</div>}
            </div>
          </div>
          <div className="mt-2.5 flex items-center gap-1.5">
            <a href={href} target="_blank" rel="noreferrer" className="flex h-7 flex-1 items-center justify-center gap-1 rounded-full bg-foreground text-caption font-medium text-background transition-opacity hover:opacity-90">
              {t("Ouvrir")} <ArrowUpRight size={13} aria-hidden />
            </a>
            <button type="button" onClick={() => copy(href)} className="flex h-7 flex-1 items-center justify-center gap-1 rounded-full border border-border text-caption font-medium transition-colors hover:bg-accent">
              {copied ? <Check size={13} className="wx-in text-success" /> : <Link2 size={13} />} {copied ? t("Lien copié") : t("Copier le lien")}
            </button>
          </div>
        </HoverCardPrimitive.Content>
      </HoverCardPrimitive.Portal>
    </HoverCardPrimitive.Root>
  );
}
