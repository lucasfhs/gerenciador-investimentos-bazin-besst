import Link from "next/link";
import { connection } from "next/server";
import { Bell } from "lucide-react";
import { getAlerts } from "@/server/user-data";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Sino com o número de alertas não lidos. */
export async function AlertsButton() {
  await connection();
  const n = (await getAlerts({ unreadOnly: true })).length;
  return (
    <Link href="/alertas" className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "relative")} aria-label={n ? `${n} alerta(s) não lido(s)` : "Alertas"}>
      <Bell />
      {n > 0 && (
        <span className="absolute top-1 right-1 grid min-w-4 place-items-center rounded-full bg-link px-1 text-[10px] leading-4 font-semibold text-white">{n}</span>
      )}
    </Link>
  );
}

export function AlertsButtonFallback() {
  return (
    <Link href="/alertas" className={buttonVariants({ variant: "ghost", size: "icon" })} aria-label="Alertas">
      <Bell />
    </Link>
  );
}
