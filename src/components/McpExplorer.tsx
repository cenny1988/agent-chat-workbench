import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertTriangle, Loader2, Play, RefreshCw, Wrench } from "lucide-react";
import { getAdapter } from "../adapters/registry";
import { useWorkbenchStore } from "../store/workbenchStore";
import type { McpToolDefinition } from "../types/mcp";
import type { AgentProfile } from "../types/normalized";
import { Badge, Button, Card } from "./ui/primitives";

interface McpExplorerProps {
  profile: AgentProfile;
}

function buildTemplateArgs(tool: McpToolDefinition): string {
  const props = tool.inputSchema?.properties ?? {};
  const sample: Record<string, unknown> = {};
  for (const [key, def] of Object.entries(props)) {
    if (def.default !== undefined) {
      sample[key] = def.default;
    } else if (def.type === "number" || def.type === "integer") {
      sample[key] = 0;
    } else if (def.type === "boolean") {
      sample[key] = false;
    } else if (def.type === "array") {
      sample[key] = [];
    } else {
      sample[key] = "";
    }
  }
  return JSON.stringify(sample, null, 2);
}

export function McpExplorer({ profile }: McpExplorerProps) {
  const { context, bearerTokensByProfile, authRevision } = useWorkbenchStore();
  const bearerToken = bearerTokensByProfile[profile.id] ?? "";
  const adapter = getAdapter(profile.adapter);
  const auth = { profile, context, bearerToken };

  const [selectedTool, setSelectedTool] = useState<McpToolDefinition | null>(null);
  const [argsJson, setArgsJson] = useState("{}");
  const [parseErr, setParseErr] = useState<string | null>(null);

  const toolsQuery = useQuery({
    queryKey: ["mcp-tools", profile.id, profile.baseUrl, profile.chatPath, authRevision],
    queryFn: () => adapter.listMcpTools!(auth),
    enabled: Boolean(adapter.listMcpTools),
    retry: false,
  });

  const callMutation = useMutation({
    mutationFn: ({ name, args }: { name: string; args: Record<string, unknown> }) =>
      adapter.callMcpTool!(auth, name, args),
  });

  const handleSelectTool = (tool: McpToolDefinition) => {
    setSelectedTool(tool);
    setArgsJson(buildTemplateArgs(tool));
    setParseErr(null);
  };

  const handleExecute = () => {
    if (!selectedTool) return;
    setParseErr(null);
    try {
      const parsed = JSON.parse(argsJson) as Record<string, unknown>;
      callMutation.mutate({ name: selectedTool.name, args: parsed });
    } catch {
      setParseErr("JSON argomenti non valido.");
    }
  };

  return (
    <div className="min-w-0 flex-1 overflow-y-auto bg-slate-950 p-3 sm:p-6">
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-100 sm:text-lg">MCP Tool Explorer (Streamable-HTTP)</h2>
            <p className="break-all text-xs text-slate-400">
              Endpoint: <code className="text-sky-300">{profile.baseUrl}{profile.chatPath}</code>
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => void toolsQuery.refetch()}>
            <RefreshCw className="h-3.5 w-3.5" />
            Ricarica tools/list
          </Button>
        </div>

        {toolsQuery.isError && (
          <Card className="border-amber-700/70 bg-amber-950/40 text-xs text-amber-200">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                Impossibile interrogare <code>tools/list</code>:{" "}
                {toolsQuery.error instanceof Error ? toolsQuery.error.message : "Errore di connessione"}.
              </div>
            </div>
          </Card>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Tool MCP ({toolsQuery.data?.length ?? 0})
            </div>
            {(toolsQuery.data ?? []).map((tool) => (
              <button
                key={tool.name}
                type="button"
                onClick={() => handleSelectTool(tool)}
                className={`w-full rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                  selectedTool?.name === tool.name
                    ? "border-sky-500/60 bg-slate-900"
                    : "border-slate-800 bg-slate-950 hover:border-slate-700"
                }`}
              >
                <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-sky-300">
                  <Wrench className="h-3.5 w-3.5" />
                  {tool.name}
                </div>
                {tool.description && (
                  <p className="mt-1 line-clamp-2 text-[11px] text-slate-400">{tool.description}</p>
                )}
              </button>
            ))}
          </Card>

          <Card className="space-y-3 lg:col-span-2">
            {!selectedTool ? (
              <div className="py-10 text-center text-xs text-slate-400">
                Seleziona un tool dalla lista a sinistra per compilarne gli argomenti ed eseguirlo via{" "}
                <code>tools/call</code>.
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h3 className="break-all font-mono text-sm font-semibold text-sky-300">{selectedTool.name}</h3>
                    <p className="text-xs text-slate-400">{selectedTool.description}</p>
                  </div>
                  <Button size="sm" disabled={callMutation.isPending} onClick={handleExecute}>
                    {callMutation.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                    Esegui tools/call
                  </Button>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Argomenti JSON</label>
                  <textarea
                    rows={8}
                    value={argsJson}
                    onChange={(e) => setArgsJson(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 font-mono text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                  />
                  {parseErr && <p className="mt-1 text-xs text-rose-400">{parseErr}</p>}
                </div>

                {callMutation.data && (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <Badge tone={callMutation.data.ok ? "success" : "danger"}>
                        {callMutation.data.ok ? "OK" : "ERRORE"}
                      </Badge>
                      <span className="text-xs text-slate-400">{callMutation.data.durationMs} ms</span>
                    </div>
                    <pre className="max-h-72 overflow-auto rounded-lg bg-slate-950 p-3 font-mono text-xs text-emerald-300">
                      {JSON.stringify(callMutation.data.content ?? callMutation.data.error, null, 2)}
                    </pre>
                  </div>
                )}
              </>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
