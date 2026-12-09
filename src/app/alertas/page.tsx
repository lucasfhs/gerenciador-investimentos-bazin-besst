import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { BellRing } from "lucide-react";
import { prisma } from "@/lib/db";
import { fmtBRL, fmtDate, fmtDateTime, fmtPct } from "@/lib/format";
import { cn } from "@/lib/utils";
import { LoadingBody, PageBody, PageHeader } from "@/components/panel";
import { MarkRead } from "./client";

export const metadata = { title: "Alertas" };

async function Content() {
  await connection();
  const alerts = await prisma.alert.findMany({ orderBy: [{ date: "desc" }, { id: "desc" }], take: 200 });
  const unread = alerts.filter((a) => !a.read).length;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <span className="text-muted-foreground">{unread} não lido(s)</span>
        {unread > 0 && <MarkRead ids="all" />}
      </div>
      {alerts.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-card p-8 text-muted-foreground">
          Nenhum alerta ainda. Eles são gerados pela ingestão diária quando uma ação da carteira ou do radar cruza o preço-teto para baixo no perfil ativo.
        </div>
      ) : (
        <ol className="divide-y rounded-xl border bg-card shadow-xs">
          {alerts.map((a) => (
            <li key={a.id} className={cn("flex flex-wrap items-center gap-4 px-5 py-4", !a.read && "bg-link/6")}>
              <BellRing className={cn("size-4 shrink-0", a.read ? "text-muted-foreground" : "text-link")} />
              <div className="min-w-0 flex-1">
                <div>
                  <Link href={`/acao/${a.ticker}`} className="font-mono font-semibold hover:underline">
                    {a.ticker}
                  </Link>{" "}
                  cruzou o preço-teto para baixo
                </div>
                <div className="text-sm text-muted-foreground">
                  Pregão de {fmtDate(a.date)} · cotação {fmtBRL(a.price)} · teto {fmtBRL(a.ceiling)} (margem {fmtPct(a.ceiling / a.price - 1, true)}) · perfil {a.profile} ·
                  gerado em {fmtDateTime(a.createdAt)}
                </div>
              </div>
              {!a.read && <MarkRead ids={[a.id]} />}
            </li>
          ))}
        </ol>
      )}
      <p className="text-sm text-muted-foreground">Envio por e-mail: previsto para depois (o alerta já fica gravado no banco, pronto para um notificador).</p>
    </div>
  );
}

export default function Page() {
  return (
    <>
      <PageHeader title="Alertas" description="Ações da carteira e do radar que passaram a ficar abaixo do preço-teto." />
      <PageBody>
        <Suspense fallback={<LoadingBody />}>
          <Content />
        </Suspense>
      </PageBody>
    </>
  );
}
