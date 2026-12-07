import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Coins,
  Download,
  Fingerprint,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
  Zap,
} from "lucide-react";
import { getAdapter } from "../adapters/registry";
import { useWorkbenchStore } from "../store/workbenchStore";
import type { AgentProfile, FinopsSimLevel } from "../types/normalized";
import { Badge, Button, Card } from "./ui/primitives";

interface BillingDashboardProps {
  profile: AgentProfile;
}

export function BillingDashboard({ profile }: BillingDashboardProps) {
  const { context, bearerTokensByProfile, authRevision } = useWorkbenchStore();
  const bearerToken = bearerTokensByProfile[profile.id] ?? "";
  const [scopeProjectOnly, setScopeProjectOnly] = useState(true);
  const [exportError, setExportError] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const adapter = getAdapter(profile.adapter);
  const auth = { profile, context, bearerToken };

  const simMutation = useMutation({
    mutationFn: (level: FinopsSimLevel) => adapter.simulateFinopsUsage!(auth, level),
    onSuccess: (updatedSummary) => {
      queryClient.setQueryData(
        ["billing-summary", profile.id, context.tenantId, context.projectId, context.role, scopeProjectOnly, authRevision],
        updatedSummary,
      );
      void queryClient.invalidateQueries({ queryKey: ["billing-summary"] });
      void queryClient.invalidateQueries({ queryKey: ["billing-statement"] });
    },
  });

  const summaryQuery = useQuery({
    queryKey: ["billing-summary", profile.id, context.tenantId, context.projectId, context.role, scopeProjectOnly, authRevision],
    queryFn: () => adapter.getBillingSummary!(auth, scopeProjectOnly),
    enabled: Boolean(adapter.getBillingSummary),
    retry: false,
  });

  const statementQuery = useQuery({
    queryKey: ["billing-statement", profile.id, context.tenantId, context.projectId, context.role, scopeProjectOnly, authRevision],
    queryFn: () => adapter.getBillingStatement!(auth, scopeProjectOnly),
    enabled: Boolean(adapter.getBillingStatement),
    retry: false,
  });

  const handleExportCsv = async () => {
    if (!adapter.exportBillingCsv) return;
    setExportError(null);
    try {
      const csv = await adapter.exportBillingCsv(auth, scopeProjectOnly);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `statement_${context.tenantId}_${context.projectId}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "Errore export CSV");
    }
  };

  const summary = summaryQuery.data;
  const statement = statementQuery.data;

  return (
    <div className="min-w-0 flex-1 overflow-y-auto bg-slate-950 p-3 sm:p-6">
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-100 sm:text-lg">FinOps, Fatturazione & Prova d&apos;Utilizzo</h2>
            <p className="text-xs text-slate-400">
              Tenant: <code className="text-sky-300">{context.tenantId}</code> · Progetto:{" "}
              <code className="text-sky-300">{scopeProjectOnly ? context.projectId : "tutti i progetti"}</code> · Ruolo:{" "}
              <code className="text-sky-300">{context.role}</code>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {context.role === "admin" && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setScopeProjectOnly((v) => !v)}
              >
                {scopeProjectOnly ? "Vista singolo progetto" : "Vista intero tenant"}
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                void summaryQuery.refetch();
                void statementQuery.refetch();
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Aggiorna
            </Button>
            <Button size="sm" onClick={() => void handleExportCsv()} disabled={!summary}>
              <Download className="h-3.5 w-3.5" />
              Esporta CSV
            </Button>
          </div>
        </div>

        {exportError && (
          <Card className="border-rose-800 bg-rose-950/40 text-xs text-rose-200">{exportError}</Card>
        )}

        {summaryQuery.isError && (
          <Card className="border-amber-700/70 bg-amber-950/40 text-sm text-amber-200">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <div className="font-semibold">Accesso FinOps negato o backend non raggiungibile</div>
                <p className="mt-1 text-xs text-amber-200/80">
                  {summaryQuery.error instanceof Error ? summaryQuery.error.message : "Errore sconosciuto"}.
                  Assicurati che il ruolo nella sidebar sia <code>manager</code> o <code>admin</code>.
                </p>
              </div>
            </div>
          </Card>
        )}

        {summary && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Card>
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Anteprima Fattura</span>
                  <Coins className="h-4 w-4 text-sky-400" />
                </div>
                <div className="mt-2 text-2xl font-bold text-slate-100">
                  {summary.total_invoice_preview_eur.toFixed(2)} €
                </div>
                <div className="mt-1 text-[11px] text-slate-400">
                  Piano: <span className="text-slate-200">{summary.billing_plan}</span> (canone {summary.monthly_fee_eur} €)
                </div>
              </Card>

              <Card>
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Costo Vivo AWS</span>
                  <TrendingUp className="h-4 w-4 text-emerald-400" />
                </div>
                <div className="mt-2 text-2xl font-bold text-slate-100">
                  {summary.total_aws_cost_eur.toFixed(5)} €
                </div>
                <div className="mt-1 text-[11px] text-emerald-300">
                  Risparmio Routing+Cache: {summary.routing_and_cache_savings_eur.toFixed(5)} €
                </div>
              </Card>

              <Card>
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Margine Lordo Layer AI</span>
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                </div>
                <div className="mt-2 text-2xl font-bold text-emerald-300">
                  {summary.gross_margin_pct.toFixed(2)}%
                </div>
                <div className="mt-1 text-[11px] text-slate-400">
                  {summary.gross_margin_eur.toFixed(2)} € su {summary.total_requests} richieste
                </div>
              </Card>

              <Card>
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Margin Guard & Audit</span>
                  <ShieldAlert className="h-4 w-4 text-sky-400" />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <Badge
                    tone={
                      summary.margin_guard.status === "OK"
                        ? "success"
                        : summary.margin_guard.status === "THROTTLED"
                          ? "danger"
                          : "warning"
                    }
                  >
                    {summary.margin_guard.status}
                  </Badge>
                  <Badge tone={summary.chain_integrity_valid ? "success" : "danger"}>
                    <Fingerprint className="h-3 w-3" />
                    {summary.chain_integrity_valid ? "HMAC Valido" : "Compromesso"}
                  </Badge>
                </div>
                <div className="mt-2 text-[11px] text-slate-400">
                  AI Credits: {summary.total_ai_credits_used} / {summary.included_credits} ({summary.margin_guard.budget_utilization_pct}% budget)
                </div>
              </Card>
            </div>

            {adapter.simulateFinopsUsage && (
              <Card>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-300">
                      <Zap className="h-3.5 w-3.5" />
                      Simulatore Margin Guard (dev / simulated)
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      Testa dal vivo le soglie FinOps: downgrade automatico a Claude Haiku (115%) o throttle (160%). Richiede ruolo <code>admin</code>.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={simMutation.isPending}
                      onClick={() => simMutation.mutate("warning_80")}
                    >
                      Warning 85%
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={simMutation.isPending}
                      onClick={() => simMutation.mutate("downgrade_economy")}
                    >
                      Downgrade Economy (115%)
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={simMutation.isPending}
                      onClick={() => simMutation.mutate("throttle")}
                    >
                      Throttle (160%)
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={simMutation.isPending}
                      onClick={() => simMutation.mutate("reset_month")}
                    >
                      Reset Mese
                    </Button>
                  </div>
                </div>
                {simMutation.isError && (
                  <div className="mt-2.5 rounded-lg border border-rose-800 bg-rose-950/50 px-3 py-2 text-xs text-rose-200">
                    {simMutation.error instanceof Error
                      ? simMutation.error.message
                      : "Impossibile simulare il consumo FinOps."}
                  </div>
                )}
              </Card>
            )}

            <Card>
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-300">
                Breakdown Costi Infrastrutturali AWS (mese corrente)
              </h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {Object.entries(summary.aws_cost_breakdown_eur).map(([service, eur]) => (
                  <div key={service} className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                    <div className="text-[10px] uppercase text-slate-400">{service.replaceAll("_", " ")}</div>
                    <div className="mt-1 font-mono text-xs font-semibold text-slate-100">{eur.toFixed(6)} €</div>
                  </div>
                ))}
              </div>
            </Card>
          </>
        )}

        {statement && (
          <Card className="overflow-hidden p-0">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Estratto Conto Verificabile ({statement.items.length} eventi)
              </h3>
              <Badge tone={statement.chainIntegrityValid ? "success" : "danger"}>
                Catena HMAC-SHA256: {statement.chainIntegrityValid ? "INTEGRA" : "ERRORE"}
              </Badge>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="border-b border-slate-800 bg-slate-900/90 text-[11px] uppercase text-slate-400">
                  <tr>
                    <th className="px-3 py-2.5">Trace ID</th>
                    <th className="px-3 py-2.5">Utente</th>
                    <th className="px-3 py-2.5">Tier</th>
                    <th className="px-3 py-2.5">Azioni</th>
                    <th className="px-3 py-2.5 text-right">Token In/Out</th>
                    <th className="px-3 py-2.5 text-right">AWS €</th>
                    <th className="px-3 py-2.5 text-right">Credits</th>
                    <th className="px-3 py-2.5">Hash Proof</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {statement.items.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-6 text-center text-slate-400">
                        Nessun evento registrato ancora. Invia qualche richiesta nella vista Chat.
                      </td>
                    </tr>
                  ) : (
                    statement.items.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-900/60">
                        <td className="px-3 py-2 font-mono text-sky-300">{row.trace_id}</td>
                        <td className="px-3 py-2 text-slate-300">{row.actor_id}</td>
                        <td className="px-3 py-2">
                          <Badge tone={row.model_tier === "economy" ? "success" : "info"}>{row.model_tier}</Badge>
                        </td>
                        <td className="max-w-xs truncate px-3 py-2 text-slate-300" title={row.action_summary}>
                          {row.action_summary}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-slate-300">
                          {row.input_tokens}/{row.output_tokens}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-slate-100">
                          {row.total_aws_cost_eur.toFixed(6)}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-sky-300">{row.ai_credits}</td>
                        <td className="px-3 py-2 font-mono text-[10px] text-emerald-300/90">
                          {row.integrity_hash.slice(0, 14)}...
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
