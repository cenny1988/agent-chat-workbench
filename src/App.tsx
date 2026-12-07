import { useQuery } from "@tanstack/react-query";
import { getAdapter } from "./adapters/registry";
import { BillingDashboard } from "./components/BillingDashboard";
import { ChatPane } from "./components/ChatPane";
import { EvalDashboard } from "./components/EvalDashboard";
import { McpExplorer } from "./components/McpExplorer";
import { Sidebar } from "./components/Sidebar";
import { TransparencyPanel } from "./components/TransparencyPanel";
import { useWorkbenchStore } from "./store/workbenchStore";

export function App() {
  const {
    profiles,
    activeProfileId,
    activeView,
    context,
    bearerTokensByProfile,
    authRevision,
    turnsByProfile,
    selectedTurnId,
  } = useWorkbenchStore();

  const activeProfile = profiles.find((p) => p.id === activeProfileId) ?? profiles[0];
  const bearerToken = bearerTokensByProfile[activeProfile.id] ?? "";
  const adapter = getAdapter(activeProfile.adapter);

  const healthQuery = useQuery({
    queryKey: ["health", activeProfile.id, activeProfile.baseUrl, activeProfile.chatPath, authRevision],
    queryFn: () => adapter.checkHealth({ profile: activeProfile, context, bearerToken }),
    refetchInterval: (query) => (query.state.data?.ok ? 30_000 : 5_000),
    retry: false,
  });

  const turns = turnsByProfile[activeProfile.id] ?? [];
  const selectedTurn =
    turns.find((t) => t.id === selectedTurnId) ??
    [...turns].reverse().find((t) => t.role === "assistant") ??
    null;

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-950 text-slate-100">
      <Sidebar
        activeProfile={activeProfile}
        health={healthQuery.data}
        healthLoading={healthQuery.isLoading}
        onRetryHealth={() => void healthQuery.refetch()}
      />

      {activeView === "chat" && (
        <>
          <ChatPane profile={activeProfile} />
          {activeProfile.capabilities.transparency && <TransparencyPanel turn={selectedTurn} />}
        </>
      )}

      {activeView === "billing" && activeProfile.capabilities.billing && (
        <BillingDashboard profile={activeProfile} />
      )}

      {activeView === "evals" && activeProfile.capabilities.evals && (
        <EvalDashboard profile={activeProfile} />
      )}

      {activeView === "mcp" && activeProfile.capabilities.mcpTools && (
        <McpExplorer profile={activeProfile} />
      )}
    </div>
  );
}

export default App;
