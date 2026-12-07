import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  AlertTriangle,
  BookOpen,
  Coins,
  Loader2,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Wrench,
} from "lucide-react";
import { getAdapter } from "../adapters/registry";
import { useWorkbenchStore } from "../store/workbenchStore";
import type { AgentProfile, NormalizedAgentTurn } from "../types/normalized";
import { Badge, Button } from "./ui/primitives";
import { cn } from "../lib/cn";

interface ChatPaneProps {
  profile: AgentProfile;
}

export function ChatPane({ profile }: ChatPaneProps) {
  const {
    context,
    bearerTokensByProfile,
    sessionId,
    turnsByProfile,
    selectedTurnId,
    appendTurn,
    startNewSession,
    selectTurn,
  } = useWorkbenchStore();

  const bearerToken = bearerTokensByProfile[profile.id] ?? "";

  const [prompt, setPrompt] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const turns = turnsByProfile[profile.id] ?? [];

  useEffect(() => {
    if (typeof bottomRef.current?.scrollIntoView === "function") {
      bottomRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [turns.length, sending]);

  const sendPrompt = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || sending) return;

    const userTurn: NormalizedAgentTurn = {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      role: "user",
      content: clean,
      toolCalls: [],
      citations: [],
      memoryEvents: [],
      graphSteps: [],
    };
    appendTurn(profile.id, userTurn);
    setPrompt("");
    setSending(true);

    try {
      const adapter = getAdapter(profile.adapter);
      const reply = await adapter.sendMessage({
        profile,
        prompt: clean,
        sessionId,
        context,
        bearerToken,
        idempotencyKey: `ui-${crypto.randomUUID()}`,
      });
      appendTurn(profile.id, reply);
    } catch (err) {
      appendTurn(profile.id, {
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        role: "error",
        content: err instanceof Error ? err.message : "Errore durante la chiamata all'agente.",
        toolCalls: [],
        citations: [],
        memoryEvents: [],
        graphSteps: [],
      });
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendPrompt(prompt);
  };

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col bg-slate-950">
      <header className="flex items-center justify-between border-b border-slate-800 px-5 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-sm font-semibold text-slate-100">{profile.name}</h2>
            <Badge tone="info">{profile.adapter}</Badge>
            {profile.capabilities.multiTenantContext && (
              <Badge tone="neutral">
                {context.tenantId} / {context.projectId} ({context.role})
              </Badge>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Sessione attiva: <code className="text-sky-300">{sessionId}</code>
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={startNewSession}
          title="Avvia nuova sessione conversazionale mantenendo la memoria long-term sul backend"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Nuova sessione
        </Button>
      </header>

      {profile.quickPrompts && profile.quickPrompts.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-800/80 bg-slate-900/40 px-4 py-2">
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-sky-400" />
          {profile.quickPrompts.map((qp) => (
            <button
              key={qp.label}
              type="button"
              disabled={sending}
              onClick={() => void sendPrompt(qp.prompt)}
              className="shrink-0 rounded-full border border-slate-700/90 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-200 hover:border-sky-500/60 hover:text-sky-300 disabled:opacity-50 cursor-pointer"
            >
              {qp.label}
            </button>
          ))}
        </div>
      )}

      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {turns.length === 0 && (
          <div className="mx-auto mt-10 max-w-lg rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-6 text-center">
            <h3 className="text-sm font-semibold text-slate-200">Pronto a interrogare l&apos;agente</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              Invia una domanda qui sotto oppure clicca uno degli scenari rapidi in alto. Ogni risposta
              dell&apos;assistente è ispezionabile nel pannello laterale destro con tool calls, fonti RAG,
              guardrails e costo AWS.
            </p>
          </div>
        )}

        {turns.map((turn) => {
          const isUser = turn.role === "user";
          const isError = turn.role === "error";
          const isSelected = turn.id === selectedTurnId;

          return (
            <div key={turn.id} className={cn("flex", isUser ? "justify-end" : "justify-start")}>
              <div
                onClick={() => {
                  if (turn.role === "assistant") selectTurn(turn.id);
                }}
                className={cn(
                  "max-w-[85%] rounded-2xl border px-4 py-3 text-sm",
                  isUser && "border-sky-500/40 bg-sky-500/15 text-slate-100",
                  isError && "border-rose-700/70 bg-rose-950/60 text-rose-200",
                  turn.role === "assistant" &&
                    cn(
                      "cursor-pointer bg-slate-900/90 text-slate-100 transition-colors",
                      isSelected
                        ? "border-sky-500/70 ring-1 ring-sky-500/30"
                        : "border-slate-800 hover:border-slate-700",
                    ),
                )}
              >
                {isError ? (
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                    <span>{turn.content}</span>
                  </div>
                ) : (
                  <div className="markdown-body leading-relaxed">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{turn.content}</ReactMarkdown>
                  </div>
                )}

                {turn.role === "assistant" && (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-800/90 pt-2">
                    <Badge tone="neutral">
                      <Wrench className="h-3 w-3" />
                      {turn.toolCalls.length} tool
                    </Badge>
                    {turn.citations.length > 0 && (
                      <Badge tone="info">
                        <BookOpen className="h-3 w-3" />
                        {turn.citations.length} fonti KB
                      </Badge>
                    )}
                    {turn.guardrails?.intervened && (
                      <Badge tone="warning">
                        <ShieldAlert className="h-3 w-3" />
                        Guardrail attivo
                      </Badge>
                    )}
                    {turn.usage && (
                      <Badge tone="success">
                        <Coins className="h-3 w-3" />
                        {turn.usage.aiCredits} cr · {turn.usage.totalAwsCostEur.toFixed(4)} €
                      </Badge>
                    )}
                    {typeof turn.runtimeMs === "number" && (
                      <span className="ml-auto text-[11px] text-slate-500">
                        {turn.runtimeMs.toFixed(0)} ms
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {sending && (
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
            Esecuzione grafo agente e verifica Guardrails...
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={handleSubmit} className="border-t border-slate-800 bg-slate-950 p-3.5">
        <div className="flex items-end gap-2 rounded-xl border border-slate-700 bg-slate-900/90 p-2 focus-within:border-sky-500">
          <textarea
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void sendPrompt(prompt);
              }
            }}
            placeholder="Scrivi una richiesta all'agente (Invio per inviare, Shift+Invio per andare a capo)..."
            className="max-h-40 flex-1 resize-none bg-transparent px-2 py-1 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
          />
          <Button type="submit" disabled={sending || !prompt.trim()}>
            <Send className="h-4 w-4" />
            Invia
          </Button>
        </div>
      </form>
    </div>
  );
}
