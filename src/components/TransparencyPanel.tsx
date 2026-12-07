import { useState } from "react";
import {
  BookOpen,
  Brain,
  CheckCircle2,
  Coins,
  Fingerprint,
  GitBranch,
  ShieldCheck,
  Wrench,
  X,
  XCircle,
} from "lucide-react";
import type { NormalizedAgentTurn } from "../types/normalized";
import { Badge, Card } from "./ui/primitives";
import { cn } from "../lib/cn";

type InspectorTab = "tools" | "citations" | "guardrails" | "finops";

interface TransparencyPanelProps {
  turn: NormalizedAgentTurn | null;
  onClose?: () => void;
}

export function TransparencyPanel({ turn, onClose }: TransparencyPanelProps) {
  const [tab, setTab] = useState<InspectorTab>("tools");

  const tabs: Array<{ id: InspectorTab; label: string; icon: typeof Wrench; count?: number }> = [
    { id: "tools", label: "Tool & Steps", icon: Wrench, count: turn?.toolCalls.length },
    { id: "citations", label: "Fonti RAG", icon: BookOpen, count: turn?.citations.length },
    { id: "guardrails", label: "Guard & Mem", icon: ShieldCheck },
    { id: "finops", label: "FinOps", icon: Coins },
  ];

  return (
    <aside className="flex h-full w-full flex-col border-l border-slate-800 bg-slate-950/95">
      <div className="flex items-start justify-between gap-2 border-b border-slate-800 px-4 py-3">
        <div className="min-w-0">
          <h2 className="truncate text-xs font-semibold uppercase tracking-wider text-slate-300">
            Trasparenza & Provenienza Dati
          </h2>
          <p className="mt-0.5 truncate text-[11px] text-slate-400">
            {turn?.traceId ? `Trace: ${turn.traceId}` : "Seleziona una risposta per ispezionare fonti e costi"}
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi pannello Trasparenza"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-4 border-b border-slate-800 bg-slate-900/50 p-1">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[11px] transition-colors cursor-pointer",
                active ? "bg-slate-800 font-semibold text-sky-300" : "text-slate-400 hover:text-slate-200",
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>
                {item.label}
                {typeof item.count === "number" && item.count > 0 ? ` (${item.count})` : ""}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3.5 text-xs">
        {!turn ? (
          <div className="rounded-xl border border-dashed border-slate-800 p-5 text-center text-slate-400">
            Nessun turno selezionato. Invia un messaggio o clicca una risposta nella chat.
          </div>
        ) : (
          <>
            {tab === "tools" && (
              <>
                {turn.graphSteps.length > 0 && (
                  <Card className="p-3">
                    <div className="mb-2 flex items-center gap-1.5 font-semibold text-slate-200">
                      <GitBranch className="h-3.5 w-3.5 text-sky-400" />
                      Execution Graph ({turn.topology ?? "single"})
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      {turn.graphSteps.map((step, idx) => (
                        <Badge key={`${step}-${idx}`} tone="neutral">
                          {step}
                        </Badge>
                      ))}
                    </div>
                  </Card>
                )}

                {turn.toolCalls.length === 0 ? (
                  <Card className="p-3 text-slate-400">
                    Nessun tool invocato per questa risposta.
                  </Card>
                ) : (
                  turn.toolCalls.map((tc, idx) => (
                    <Card key={`${tc.toolName}-${idx}`} className="space-y-2 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-sky-300">{tc.toolName}</span>
                        <div className="flex items-center gap-1">
                          <Badge tone={tc.ok ? "success" : "danger"}>
                            {tc.ok ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                            {tc.durationMs} ms
                          </Badge>
                        </div>
                      </div>
                      <div className="flex gap-1.5">
                        <Badge tone="neutral">{tc.domain}</Badge>
                        {tc.gatewayMode && <Badge tone="info">{tc.gatewayMode}</Badge>}
                      </div>
                      <div>
                        <div className="mb-1 text-[10px] uppercase text-slate-400">Argomenti</div>
                        <pre className="max-h-32 overflow-auto rounded-lg bg-slate-950 p-2 font-mono text-[11px] text-slate-300">
                          {JSON.stringify(tc.arguments, null, 2)}
                        </pre>
                      </div>
                      <div>
                        <div className="mb-1 text-[10px] uppercase text-slate-400">Output</div>
                        <pre className="max-h-40 overflow-auto rounded-lg bg-slate-950 p-2 font-mono text-[11px] text-emerald-300/90">
                          {JSON.stringify(tc.output, null, 2)}
                        </pre>
                      </div>
                    </Card>
                  ))
                )}
              </>
            )}

            {tab === "citations" && (
              <>
                {turn.citations.length === 0 ? (
                  <Card className="p-3 text-slate-400">
                    Nessun documento Knowledge Base recuperato in questo turno.
                  </Card>
                ) : (
                  turn.citations.map((cit, idx) => (
                    <Card key={`${cit.docId}-${idx}`} className="space-y-2 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-slate-100">{cit.title}</div>
                          <div className="text-[11px] text-sky-300">{cit.section}</div>
                        </div>
                        <Badge tone="info">score {cit.score}</Badge>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        <Badge tone="neutral">{cit.docId}</Badge>
                        {cit.visibility && <Badge tone="neutral">{cit.visibility}</Badge>}
                      </div>
                      <div className="truncate font-mono text-[10px] text-slate-500" title={cit.s3Uri}>
                        {cit.s3Uri}
                      </div>
                      <p className="rounded-lg bg-slate-950 p-2 text-[11px] leading-relaxed text-slate-300">
                        {cit.content.slice(0, 320)}
                        {cit.content.length > 320 ? "..." : ""}
                      </p>
                    </Card>
                  ))
                )}
              </>
            )}

            {tab === "guardrails" && (
              <>
                <Card className="space-y-2.5 p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-200">Guardrails</span>
                    <Badge tone={turn.guardrails?.intervened ? "warning" : "success"}>
                      {turn.guardrails?.intervened ? "INTERVENED" : "PASS"}
                    </Badge>
                  </div>
                  {turn.guardrails ? (
                    <>
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div className="rounded-lg bg-slate-950 p-2">
                          <div className="text-slate-400">Input</div>
                          <div className="font-mono text-slate-200">{turn.guardrails.inputAction}</div>
                        </div>
                        <div className="rounded-lg bg-slate-950 p-2">
                          <div className="text-slate-400">Output</div>
                          <div className="font-mono text-slate-200">{turn.guardrails.outputAction}</div>
                        </div>
                      </div>
                      <div>
                        <div className="mb-1 flex justify-between text-[11px]">
                          <span className="text-slate-400">Contextual Grounding</span>
                          <span className="font-semibold text-emerald-300">
                            {Math.round(turn.guardrails.groundingScore * 100)}%
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                          <div
                            className="h-full bg-emerald-400"
                            style={{ width: `${Math.round(turn.guardrails.groundingScore * 100)}%` }}
                          />
                        </div>
                      </div>
                      {turn.guardrails.indirectInjectionNeutralized && (
                        <div className="rounded-lg border border-amber-700/70 bg-amber-950/50 p-2 text-[11px] font-medium text-amber-200">
                          Indirect Prompt Injection nei dati CRM neutralizzata prima del prompt LLM.
                        </div>
                      )}
                      {turn.guardrails.reason && (
                        <div className="rounded-lg border border-amber-800/60 bg-amber-950/40 p-2 text-[11px] text-amber-200">
                          {turn.guardrails.reason}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="text-slate-400">Nessun metadato guardrail esposto da questo adapter.</div>
                  )}
                </Card>

                <Card className="space-y-2 p-3">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-200">
                    <Brain className="h-3.5 w-3.5 text-sky-400" />
                    Memory Events ({turn.memoryEvents.length})
                  </div>
                  {turn.memoryEvents.length === 0 ? (
                    <div className="text-slate-400">Nessun evento memoria registrato.</div>
                  ) : (
                    turn.memoryEvents.map((ev, idx) => (
                      <div key={`${ev.operation}-${idx}`} className="rounded-lg bg-slate-950 p-2">
                        <div className="flex items-center justify-between">
                          <Badge tone="info">{ev.operation}</Badge>
                          <span className="font-mono text-[10px] text-slate-500">{ev.namespace}</span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-300">{ev.summary}</p>
                      </div>
                    ))
                  )}
                </Card>
              </>
            )}

            {tab === "finops" && (
              <>
                {!turn.usage ? (
                  <Card className="p-3 text-slate-400">
                    Nessun dato di metering FinOps esposto da questo adapter.
                  </Card>
                ) : (
                  <Card className="space-y-2.5 p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-200">Metering Richiesta</span>
                      <Badge tone={turn.usage.modelTier === "economy" ? "success" : "info"}>
                        tier: {turn.usage.modelTier}
                      </Badge>
                    </div>
                    <div className="font-mono text-[11px] text-slate-400">{turn.usage.modelId}</div>
                    <div className="grid grid-cols-3 gap-1.5 text-center">
                      <div className="rounded-lg bg-slate-950 p-2">
                        <div className="text-[10px] text-slate-400">Input</div>
                        <div className="font-semibold text-slate-100">{turn.usage.inputTokens}</div>
                      </div>
                      <div className="rounded-lg bg-slate-950 p-2">
                        <div className="text-[10px] text-slate-400">Cached</div>
                        <div className="font-semibold text-emerald-300">{turn.usage.cachedInputTokens}</div>
                      </div>
                      <div className="rounded-lg bg-slate-950 p-2">
                        <div className="text-[10px] text-slate-400">Output</div>
                        <div className="font-semibold text-slate-100">{turn.usage.outputTokens}</div>
                      </div>
                    </div>
                    <div className="space-y-1 rounded-lg bg-slate-950 p-2.5 text-[11px]">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Costo AWS effettivo</span>
                        <span className="font-mono text-slate-100">{turn.usage.totalAwsCostEur.toFixed(6)} €</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Risparmio Routing+Cache</span>
                        <span className="font-mono text-emerald-300">
                          {(turn.usage.routingAndCacheSavingsEur ?? 0).toFixed(6)} €
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">AI Credits scalati</span>
                        <span className="font-semibold text-sky-300">{turn.usage.aiCredits}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Margin Guard</span>
                        <Badge tone={turn.usage.marginGuardStatus === "OK" ? "success" : "warning"}>
                          {turn.usage.marginGuardStatus}
                        </Badge>
                      </div>
                    </div>
                    {turn.usage.integrityHash && (
                      <div className="rounded-lg border border-slate-800 bg-slate-950 p-2">
                        <div className="flex items-center gap-1 text-[10px] uppercase text-slate-400">
                          <Fingerprint className="h-3 w-3 text-emerald-400" />
                          HMAC-SHA256 Audit Proof
                        </div>
                        <div className="mt-1 break-all font-mono text-[10px] text-emerald-300/90">
                          {turn.usage.integrityHash}
                        </div>
                      </div>
                    )}
                  </Card>
                )}
              </>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
