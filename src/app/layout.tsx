import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import { Sprout } from "lucide-react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ActiveProfileName, DataStatusBar } from "@/components/data-status";
import { AlertsButton, AlertsButtonFallback } from "@/components/alerts-badge";
import { NavTabs, NavTabsList } from "@/components/nav";
import { DemoBanner } from "@/components/demo-banner";
import { NavigationProgress } from "@/components/navigation-progress";
import { THEME_SCRIPT, ThemeToggle } from "@/components/theme-toggle";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Gerenciador de Investimentos · Bazin & BESST", template: "%s · Bazin & BESST" },
  description: "Ações perenes pagadoras de dividendos: preço-teto, carteira e oportunidades na B3.",
  // Cartão de compartilhamento (LinkedIn, WhatsApp…). A imagem vem de app/opengraph-image.png e, na
  // Vercel, o endereço absoluto usa o domínio de produção do projeto.
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: "Gerenciador de Investimentos · Bazin & BESST",
    title: "Gerenciador de Investimentos · Bazin & BESST",
    description: "Dividendos na B3: preço-teto de Bazin, carteira perene de Barsi, oportunidades, aporte do mês e simulador de renda passiva.",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        <TooltipProvider>
          <Suspense fallback={null}>
            <DemoBanner />
          </Suspense>
          <header className="sticky top-0 z-40 border-b bg-card/80 backdrop-blur-md supports-backdrop-filter:bg-card/70">
            <div className="mx-auto flex h-16 max-w-[1600px] items-center gap-3 px-4 sm:px-6">
              <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
                <span className="grid size-8 place-items-center rounded-lg bg-foreground text-background">
                  <Sprout className="size-4.5" />
                </span>
                <span className="hidden flex-col leading-tight sm:flex">
                  <span>Gerenciador de Investimentos</span>
                  <span className="text-xs font-normal text-muted-foreground">Bazin · BESST</span>
                </span>
              </Link>
              <svg viewBox="0 0 24 24" className="size-6 text-border" aria-hidden>
                <path d="M16.88 3.549L7.12 20.451" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <Link href="/configuracoes" className="flex max-w-48 items-center gap-2 rounded-md px-2 py-1 text-sm font-medium hover:bg-muted" title="Perfil de estratégia ativo">
                <span className="size-2 shrink-0 rounded-full bg-link" />
                <Suspense fallback={<span className="text-muted-foreground">…</span>}>
                  <ActiveProfileName />
                </Suspense>
              </Link>
              <div className="ml-auto flex items-center gap-1 sm:gap-2">
                <Suspense fallback={null}>
                  <DataStatusBar />
                </Suspense>
                <Suspense fallback={<AlertsButtonFallback />}>
                  <AlertsButton />
                </Suspense>
                <ThemeToggle />
              </div>
            </div>
            <div className="mx-auto max-w-[1600px] px-2 sm:px-4">
              <Suspense fallback={<NavTabsList path="" />}>
                <NavTabs />
              </Suspense>
            </div>
          </header>
          <main className="flex-1">{children}</main>
          <footer className="border-t bg-card">
            <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2 px-4 py-5 text-sm text-muted-foreground sm:px-6">
              <span>Ferramenta de uso pessoal. Não é recomendação de investimento.</span>
              <span>Dados públicos de B3, CVM e Yahoo Finance podem ter atrasos ou erros: confira antes de decidir.</span>
            </div>
          </footer>
        </TooltipProvider>
      </body>
    </html>
  );
}
