"use client";

import { Children, memo, useEffect, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check, Copy, RotateCcw } from "lucide-react";
import { Mention, rehypeMentions } from "@/components/agents/mention";
import { copyText } from "@/components/ui/feedback";
import { Tip } from "@/components/ui/tip";
import { WebLink } from "@/components/agents/web-cards";
import { linkSources, openDocument, placeIn, type Source } from "@/lib/documents";
import { rehypeLinkCards } from "@/lib/links";
import { blocksOf } from "@/lib/markdown";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

const text = (node) =>
  Children.toArray(node)
    .map((c) => (typeof c === "string" || typeof c === "number" ? c : text((c as any)?.props?.children)))
    .join("");

// « +1,24 % » en vert, « −0,62 % » en rouge, dans les tableaux.
function Cell({ node, children, ...props }: { node?: any; children?: React.ReactNode; [key: string]: any }) {
  const value = text(children).trim();
  const tone = /^\+\s?\d/.test(value) && /%$/.test(value) ? "up" : /^[−-]\s?\d/.test(value) && /%$/.test(value) ? "down" : null;
  return <td {...props} className={tone ?? undefined}>{tone === "up" ? "▲ " : tone === "down" ? "▼ " : ""}{children}</td>;
}

// « language-ts » → « ts », écrit par le modèle en tête du bloc.
const languageOf = (node) => String(node?.children?.[0]?.properties?.className ?? "").match(/language-([\w+#.-]+)/)?.[1] ?? "";

function CodeBlock({ node, children, ...props }: { node?: any; children?: React.ReactNode; [key: string]: any }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="code-block">
      <div className="flex h-9 items-center justify-between gap-2 pl-3.5 pr-1.5">
        <span className="truncate font-mono text-micro text-ink-3">{languageOf(node) || t("texte")}</span>
        <button
          type="button"
          aria-label={copied ? t("Copié") : t("Copier le code")}
          onClick={async () => {
            if (await copyText(text(children))) {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }
          }}
          className="flex h-7 items-center gap-1.5 rounded-chip px-2 text-micro text-ink-3 transition-colors duration-100 hover:bg-hover-2 hover:text-ink"
        >
          {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? t("Copié") : t("Copier")}
        </button>
      </div>
      <pre {...props}>{children}</pre>
    </div>
  );
}

const COMPONENTS = {
  a: ({ node, ...props }: { node?: any; [key: string]: any }) => <WebLink {...props} />,
  table: ({ node, ...props }: { node?: any; [key: string]: any }) => <div className="table-wrap"><table {...props} /></div>,
  td: Cell,
  pre: CodeBlock,
  // Pas d'images distantes : une réponse ne doit pas pouvoir contacter un serveur tiers.
  img: ({ alt }: { alt?: any }) => <span>{alt}</span>,
};

const NOBODY: any[] = [];
const NONE: Source[] = [];

const titleOf = (s: Source) => [s.name, placeIn(s, s.page)].filter(Boolean).join(", ");

// Le numéro d'une source, dans le fil du texte.
const SourceMark = ({ source, n }: { source: Source; n: number }) => (
  <Tip label={titleOf(source)}>
    <button type="button" aria-label={t("Source {0} : {1}", n, titleOf(source))} onClick={() => openDocument(source.id, source.page)} className="source-mark">{n}</button>
  </Tip>
);

// La coloration du code pèse plus lourd que tout le reste de la page : elle n'arrive qu'avec le premier bloc de code.
const CODE = /^\s*(```|~~~)/m;
let highlighter: any = null;
function useHighlight(source: string) {
  const [plugin, setPlugin] = useState(() => highlighter);
  const wanted = !plugin && CODE.test(source);
  useEffect(() => {
    if (!wanted) return;
    let left = false;
    import("rehype-highlight").then((m) => {
      highlighter = m.default;
      if (!left) setPlugin(() => highlighter);
    }, () => {});
    return () => void (left = true);
  }, [wanted]);
  return plugin;
}

const REMARK = [remarkGfm];
const Block = memo(function Block({ text: source, plugins, components }: { text: string; plugins: any[]; components: any }) {
  return <ReactMarkdown remarkPlugins={REMARK} rehypePlugins={plugins} components={components}>{source}</ReactMarkdown>;
});

// `agents` : les Poks dont le nom devient une mention colorée.
export const Markdown = memo(function Markdown({ text: source, streaming, agents = NOBODY, sources = NONE }: { text?: string; streaming?: boolean; agents?: any[]; sources?: Source[] }) {
  const highlight = useHighlight(source);
  const plugins = useMemo(() => [...(highlight ? [highlight] : []), rehypeLinkCards, () => rehypeMentions(agents)], [agents, highlight]);
  const components = useMemo(
    () => ({
      ...COMPONENTS,
      "pok-mention": ({ name }: { name?: string }) => {
        const agent = agents.find((a) => a.name === name);
        return agent ? <Mention agent={agent} /> : <>{name}</>;
      },
      a: (props: any) => {
        const n = Number(String(props.href ?? "").match(/^#source-(\d+)$/)?.[1] ?? NaN);
        return sources[n] ? <SourceMark source={sources[n]} n={n + 1} /> : COMPONENTS.a(props);
      },
    }),
    [agents, sources],
  );
  const linked = useMemo(() => (sources.length ? linkSources(source, sources) : source), [source, sources]);
  return (
    <div className={cn("markdown", streaming && "is-streaming")}>
      {(streaming ? blocksOf(linked) : [linked]).map((block, i) => <Block key={i} text={block} plugins={plugins} components={components} />)}
    </div>
  );
});

// Tableaux, code, titres, longues listes : la bulle s'élargit, mais reste une bulle.
const RICH = /^\s*(```|~~~|#{1,4} |\|.*\|)/m;
export const isRich = (source: string) => RICH.test(source) || source.length > 420 || (source.match(/^\s*([-*+]|\d+\.) /gm)?.length ?? 0) > 4;

export function Action({ label, onClick, children }: { label?: any; onClick?: (...args: any[]) => any; children?: React.ReactNode }) {
  return (
    <Tip label={label}>
      <button type="button" aria-label={label} onClick={onClick} className="grid size-7 place-items-center rounded-full text-ink-3 transition-colors duration-100 hover:bg-hover-2 hover:text-ink">
        {children}
      </button>
    </Tip>
  );
}

// Réponse en streaming (Markdown + curseur), puis barre d'actions une fois terminée.
// Courte, elle tient dans une bulle ; longue ou riche, elle prend toute la largeur.
// `children` (validations…) s'affiche entre le texte et la barre d'actions.
export function StreamingText({ text: source, streaming, meta, metaDetail, onRetry, agents, sources, joined, className, children }: { sources?: Source[]; className?: any; agents?: any[]; joined?: boolean; text?: any; streaming?: any; meta?: any; metaDetail?: any; onRetry?: (...args: any[]) => any; children?: React.ReactNode }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    if (await copyText(source)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  }

  return (
    <div className={cn("bui group relative w-full", className)}>
      <div className={cn("bubble-pok", isRich(source) && "bubble-rich", joined && "joined-above")}>
        <Markdown text={source} streaming={streaming} agents={agents} sources={sources} />
      </div>
      {!streaming && sources?.length > 0 && (
        <ul aria-label={t("Sources")} className="mt-1.5 flex flex-wrap gap-1.5">
          {sources.map((s, i) => (
            <li key={i} className="min-w-0 max-w-full">
              <button type="button" onClick={() => openDocument(s.id, s.page)} className="flex h-7 max-w-full items-center gap-1.5 rounded-full border border-border px-2.5 text-caption text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
                <span className="tabular-nums text-ink-3">{i + 1}</span>
                <span className="max-w-56 truncate">{s.name}</span>
                {placeIn(s, s.page) && <span className="shrink-0 tabular-nums text-ink-3">{placeIn(s, s.page)}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {children}
      {!streaming && (
        <div className="mt-0.5 flex h-7 flex-wrap items-center gap-0.5 transition-opacity focus-within:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0">
          <Action label={copied ? t("Copié") : t("Copier la réponse")} onClick={copy}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
          </Action>
          {onRetry && (
            <Action label={t("Réessayer")} onClick={onRetry}>
              <RotateCcw size={14} />
            </Action>
          )}
          {meta && (
            <Tip label={metaDetail}>
              <span tabIndex={metaDetail ? 0 : undefined} className="ml-1 rounded-[4px] text-micro tabular-nums text-ink-3">{meta}</span>
            </Tip>
          )}
        </div>
      )}
    </div>
  );
}
