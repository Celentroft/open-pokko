import { cn } from "@/lib/utils";

// En-tête et largeur communs à toutes les pages : 672 px (lecture), 768 px (données).
export function Page({ title, badge, subtitle, action, wide, children, className }: { title?: any; badge?: any; subtitle?: any; action?: any; wide?: any; children?: React.ReactNode; className?: string }) {
  return (
    <div className="animate-page h-full overflow-y-auto px-4 pb-10 pt-6 sm:px-6 sm:pt-10">
      <div className={cn("mx-auto", wide ? "max-w-3xl" : "max-w-[672px]", className)}>
        {title && (
          <div className="mb-6 flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="flex items-center gap-2.5 text-page font-bold">
                {title}
                {badge}
              </h1>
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
