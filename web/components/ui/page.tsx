import { cn } from "@/lib/utils";

// En-tête et largeur communs à toutes les pages : 680 px (lecture), 960 px (grilles).
export function Page({ title, subtitle, action, wide, children, className }: { title?: React.ReactNode; subtitle?: React.ReactNode; action?: React.ReactNode; wide?: boolean; children?: React.ReactNode; className?: string }) {
  return (
    <div className="animate-page h-full overflow-y-auto px-4 pb-12 pt-5 sm:px-8 sm:pt-12">
      <div className={cn("mx-auto", wide ? "max-w-[960px]" : "max-w-[680px]", className)}>
        {title && (
          <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1 basis-72">
              <h1 className="text-page font-semibold max-md:sr-only">{title}</h1>
              {subtitle && <p className="mt-1 text-muted-foreground">{subtitle}</p>}
            </div>
            {action}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

export function SectionTitle({ children, action, className, as: Tag = "h2" }: { children?: React.ReactNode; action?: any; className?: string; as?: any }) {
  return (
    <div className={cn("mb-2 flex min-h-6 items-center justify-between gap-3", className)}>
      <Tag className="section-title">{children}</Tag>
      {action}
    </div>
  );
}
