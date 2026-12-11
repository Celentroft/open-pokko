"use client";

import { Children, memo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check, Copy, RotateCcw } from "lucide-react";
import { copyText } from "@/components/ui/feedback";
import { Tip } from "@/components/ui/tip";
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

function CodeBlock({ node, children, ...props }: { node?: any; children?: React.ReactNode; [key: string]: any }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="code-block group relative">
      <pre {...props}>{children}</pre>
      <button
        type="button"
        aria-label={copied ? t("Copié") : t("Copier le code")}
        onClick={async () => {
          if (await copyText(text(children))) {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }
        }}
        className="absolute right-2 top-2 grid size-7 place-items-center rounded-chip bg-surface text-ink-3 opacity-0 shadow-hairline transition-opacity duration-150 hover:text-ink focus-visible:opacity-100 group-hover:opacity-100"
      >
        {copied ? <Check size={14} /> : <Copy size={14} />}
      </button>
    </div>
  );
}

const COMPONENTS = {
  a: ({ node, ...props }: { node?: any; [key: string]: any }) => <a {...props} target="_blank" rel="noreferrer" />,
  table: ({ node, ...props }: { node?: any; [key: string]: any }) => <div className="table-wrap"><table {...props} /></div>,
  td: Cell,
  pre: CodeBlock,
  // Pas d'images distantes : une réponse ne doit pas pouvoir contacter un serveur tiers.
  img: ({ alt }: { alt?: any }) => <span>{alt}</span>,
};

export const Markdown = memo(function Markdown({ text: source, streaming }: { text?: string; streaming?: boolean }) {
  return (
    <div className={cn("markdown", streaming && "is-streaming")}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={COMPONENTS}>{source}</ReactMarkdown>
    </div>
  );
});

export function Action({ label, onClick, children }: { label?: any; onClick?: (...args: any[]) => any; children?: React.ReactNode }) {
  return (
    <Tip label={label}>
      <button type="button" aria-label={label} onClick={onClick} className="grid size-8 place-items-center rounded-control text-ink-3 transition-colors duration-100 hover:bg-hover-2 hover:text-ink">
        {children}
      </button>
    </Tip>
  );
}

// Réponse en streaming (Markdown + curseur), puis barre d'actions une fois terminée.
// `children` (validations…) s'affiche entre le texte et la barre d'actions.
export function StreamingText({ text: source, streaming, meta, metaDetail, onRetry, children }: { text?: any; streaming?: any; meta?: any; metaDetail?: any; onRetry?: (...args: any[]) => any; children?: React.ReactNode }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    if (await copyText(source)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  }

  return (
    <div className="bui group w-full">
      <div className="bubble-pok">
        <Markdown text={source} streaming={streaming} />
      </div>
      {children}
      {!streaming && (
        <div className="mt-1 flex flex-wrap items-center gap-0.5 transition-opacity focus-within:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0">
          <Action label={copied ? t("Copié") : t("Copier la réponse")} onClick={copy}>
            {copied ? <Check size={15} /> : <Copy size={15} />}
          </Action>
          {onRetry && (
            <Action label={t("Réessayer")} onClick={onRetry}>
              <RotateCcw size={15} />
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
