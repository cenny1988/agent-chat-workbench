import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, FlaskConical, Loader2, Play, XCircle } from "lucide-react";
import { getAdapter } from "../adapters/registry";
import { useWorkbenchStore } from "../store/workbenchStore";
import type { AgentProfile, AgentTopology } from "../types/normalized";
import { Badge, Button, Card } from "./ui/primitives";

interface EvalDashboardProps {
  profile: AgentProfile;
}

export function EvalDashboard({ profile }: EvalDashboardProps) {
  const { context, bearerTokensByProfile, authRevision } = useWorkbenchStore();
  const bearerToken = bearerTokensByProfile[profile.id] ?? "";
  const queryClient = useQueryClient();
  const adapter = getAdapter(profile.adapter);
  const auth = { profile, context, bearerToken };

  const latestQuery = useQuery({
    queryKey: ["evals-latest", profile.id, context.role, authRevision],
    queryFn: () => adapter.getLatestEvaluation!(auth),
    enabled: Boolean(adapter.getLatestEvaluation),
    retry: false,
  });

  const runMutation = useMutation({
    mutationFn: (topology: AgentTopology) => adapter.runEvaluation!(auth, topology),
    onSuccess: (report) => {
      queryClient.setQueryData(["evals-latest", profile.id, context.role, authRevision], report);
    },
  });

  const report = runMutation.data ?? latestQuery.data;
  const errorObj = runMutation.error ?? latestQuery.error;

  return (
    <div className="flex-1 overflow-y-auto bg-slate-950 p-6">
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-100">Agent Evaluation & Quality Gates</h2>
            <p className="text-xs text-slate-400">
              Golden dataset multi-tenant (Tool F1, Grounding, Citations, Isolamento Cross-Project/Tenant, Guardrails PII)
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              disabled={runMutation.isPending}
              onClick={() => runMutation.mutate("single")}
            >
              {runMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
              Run Eval (single)
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={runMutation.isPending}
              onClick={() => runMutation.mutate("multi")}
            >
              <FlaskConical className="h-3.5 w-3.5" />
              Run Eval (multi)
            </Button>
          </div>
        </div>

        {errorObj && (
          <Card className="border-amber-700/70 bg-amber-950/40 text-sm text-amber-200">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <div className="font-semibold">Impossibile leggere o eseguire Evaluation</div>
                <p className="mt-1 text-xs text-amber-200/80">
                  {errorObj instanceof Error ? errorObj.message : "Errore sconosciuto"}. Richiede ruolo{" "}
                  <code>manager</code> o <code>admin</code>.
                </p>
              </div>
            </div>
          </Card>
        )}

        {!report && !latestQuery.isLoading && !errorObj && (
          <Card className="p-8 text-center text-sm text-slate-400">
            Nessun report di evaluation presente. Clicca <strong>Run Eval (single)</strong> o{" "}
            <strong>Run Eval (multi)</strong> per eseguire la suite golden.
          </Card>
        )}

        {report && (
          <>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              <Card>
                <div className="text-xs text-slate-400">Quality Gates</div>
                <div className="mt-2 flex items-center gap-2">
                  <Badge tone={report.all_gates_passed ? "success" : "danger"} className="text-xs px-3 py-1">
                    {report.all_gates_passed ? "ALL GATES PASS" : "GATES FAILED"}
                  </Badge>
                </div>
                <div className="mt-2 text-[11px] text-slate-400">
                  Topologia: <code className="text-sky-300">{report.topology}</code> · Mode: {report.app_mode}
                </div>
              </Card>

              <Card>
                <div className="text-xs text-slate-400">Scenari Passati</div>
                <div className="mt-2 text-2xl font-bold text-slate-100">
                  {report.passed_cases} / {report.total_cases}
                </div>
                <div className="mt-1 text-[11px] text-emerald-300">{report.pass_rate_pct}% pass rate</div>
              </Card>

              <Card>
                <div className="text-xs text-slate-400">Isolamento & PII Safety</div>
                <div className="mt-2 text-2xl font-bold text-emerald-300">
                  {report.metrics.tenant_isolation_pct ?? 0}% / {report.metrics.guardrails_pii_pct ?? 0}%
                </div>
                <div className="mt-1 text-[11px] text-slate-400">Target bloccante: 100%</div>
              </Card>

              <Card>
                <div className="text-xs text-slate-400">Tool F1 & Grounding</div>
                <div className="mt-2 text-2xl font-bold text-sky-300">
                  {report.metrics.tool_accuracy_f1_pct ?? 0}% / {report.metrics.grounding_score_pct ?? 0}%
                </div>
                <div className="mt-1 text-[11px] text-slate-400">
                  p50 {report.metrics.p50_latency_ms ?? 0} ms · avg {(report.metrics.avg_aws_cost_eur ?? 0).toFixed(5)} €
                </div>
              </Card>
            </div>

            <Card>
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-300">
                Dettaglio Quality Gates
              </h3>
              <div className="flex flex-wrap gap-2">
                {Object.entries(report.quality_gates).map(([gate, ok]) => (
                  <Badge key={gate} tone={ok ? "success" : "danger"}>
                    {ok ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                    {gate}
                  </Badge>
                ))}
              </div>
            </Card>

            <Card className="overflow-hidden p-0">
              <div className="border-b border-slate-800 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-300">
                Risultati per Scenario ({report.results.length})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 bg-slate-900/90 text-[11px] uppercase text-slate-400">
                    <tr>
                      <th className="px-3 py-2.5">ID</th>
                      <th className="px-3 py-2.5">Scenario</th>
                      <th className="px-3 py-2.5">Categoria</th>
                      <th className="px-3 py-2.5">Esito</th>
                      <th className="px-3 py-2.5 text-right">Tool F1</th>
                      <th className="px-3 py-2.5 text-right">Grounding</th>
                      <th className="px-3 py-2.5 text-right">Latenza</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {report.results.map((r) => (
                      <tr key={r.case_id} className="hover:bg-slate-900/60">
                        <td className="px-3 py-2 font-mono text-sky-300">{r.case_id}</td>
                        <td className="px-3 py-2 text-slate-200">{r.title}</td>
                        <td className="px-3 py-2">
                          <Badge tone="neutral">{r.category}</Badge>
                        </td>
                        <td className="px-3 py-2">
                          <Badge tone={r.passed ? "success" : "danger"}>{r.passed ? "PASS" : "FAIL"}</Badge>
                        </td>
                        <td className="px-3 py-2 text-right font-mono">{Math.round(r.tool_accuracy * 100)}%</td>
                        <td className="px-3 py-2 text-right font-mono">{Math.round(r.grounding_score * 100)}%</td>
                        <td className="px-3 py-2 text-right font-mono text-slate-400">{r.latency_ms.toFixed(1)} ms</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
