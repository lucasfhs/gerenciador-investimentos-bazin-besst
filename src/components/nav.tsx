"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export const NAV = [
  { href: "/", label: "Visão geral" },
  { href: "/oportunidades", label: "Oportunidades" },
  { href: "/carteira", label: "Carteira perene" },
  { href: "/investimentos", label: "Meus investimentos" },
  { href: "/aporte", label: "Aporte" },
  { href: "/calendario", label: "Calendário" },
  { href: "/simulador", label: "Simulador" },
  { href: "/alertas", label: "Alertas" },
  { href: "/configuracoes", label: "Configurações" },
];

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));

/** Abas de navegação com sublinhado na página atual. Com cacheComponents, `usePathname` fica dentro de <Suspense>. */
export function NavTabs() {
  return <NavTabsList path={usePathname()} />;
}

/** Versão sem hook, usada como fallback estático. */
export function NavTabsList({ path }: { path: string }) {
  return (
    <nav aria-label="Principal" className="-mb-px flex gap-1 overflow-x-auto [scrollbar-width:none]">
      {NAV.map((it) => {
        const active = isActive(path, it.href);
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative shrink-0 rounded-md px-3 py-3 text-sm transition-colors",
              active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
              "after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full",
              active && "after:bg-foreground",
            )}
          >
            <span className="rounded-md px-1 py-1 hover:bg-muted">{it.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
