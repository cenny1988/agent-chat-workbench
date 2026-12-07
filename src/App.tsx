import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Menu, PanelRight } from "lucide-react";
import { getAdapter } from "./adapters/registry";
import { BillingDashboard } from "./components/BillingDashboard";
import { ChatPane } from "./components/ChatPane";
import { EvalDashboard } from "./components/EvalDashboard";
import { McpExplorer } from "./components/McpExplorer";
import { Sidebar } from "./components/Sidebar";
import { TransparencyPanel } from "./components/TransparencyPanel";
import { Badge } from "./components/ui/primitives";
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

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [inspectorDrawerOpen, setInspectorDrawerOpen] = useState(false);
  const [desktopInspectorOpen, setDesktopInspectorOpen] = useState(true);

  const activeProfile = profiles.find((p) => p.id === activeProfileId) ?? profiles[0];
  const bearerToken = bearerTokensByProfile[activeProfile.id] ?? "";
  const adapter = getAdapter(activeProfile.adapter);
  const showTransparency = activeView === "chat" && activeProfile.capabilities.transparency;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSidebarOpen(false);
        setInspectorDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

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

  const handleToggleInspector = () => {
    if (typeof window !== "undefined" && window.innerWidth >= 1280) {
      setDesktopInspectorOpen((v) => !v);
    } else {
      setInspectorDrawerOpen((v) => !v);
    }
  };

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-slate-950 text-slate-100 lg:flex-row">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-800 bg-slate-950 px-3 py-2 lg:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Apri menu navigazione"
            className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-200 hover:border-slate-700 cursor-pointer"
          >
            <Menu className="h-4 w-4" />
          </button>
          <span className="truncate text-xs font-semibold text-slate-100">{activeProfile.name}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {healthQuery.data?.ok ? (
            <Badge tone="success">{healthQuery.data.appMode ?? "Online"}</Badge>
          ) : (
            <Badge tone="danger">Offline</Badge>
          )}
          {showTransparency && (
            <button
              type="button"
              onClick={() => setInspectorDrawerOpen(true)}
              aria-label="Apri pannello Trasparenza"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-xs text-sky-300 hover:border-sky-500/50 cursor-pointer"
            >
              <PanelRight className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Trasparenza</span>
            </button>
          )}
        </div>
      </div>

      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/75 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <div
        className={
          sidebarOpen
            ? "fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] lg:static lg:z-auto lg:w-64 xl:w-72 lg:shrink-0"
            : "hidden lg:block lg:w-64 xl:w-72 lg:shrink-0"
        }
      >
        <Sidebar
          activeProfile={activeProfile}
          health={healthQuery.data}
          healthLoading={healthQuery.isLoading}
          onRetryHealth={() => void healthQuery.refetch()}
          onClose={() => setSidebarOpen(false)}
        />
      </div>

      <main className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
        {activeView === "chat" && (
          <>
            <ChatPane
              profile={activeProfile}
              showInspectorToggle={showTransparency}
              inspectorOpen={desktopInspectorOpen || inspectorDrawerOpen}
              onToggleInspector={handleToggleInspector}
              onInspectTurn={() => {
                if (typeof window !== "undefined" && window.innerWidth < 1280) {
                  setInspectorDrawerOpen(true);
                }
              }}
            />
            {showTransparency && desktopInspectorOpen && (
              <div className="hidden xl:block xl:w-80 2xl:w-96 xl:shrink-0">
                <TransparencyPanel
                  turn={selectedTurn}
                  onClose={() => setDesktopInspectorOpen(false)}
                />
              </div>
            )}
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
      </main>

      {showTransparency && inspectorDrawerOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-slate-950/75 backdrop-blur-xs xl:hidden"
            onClick={() => setInspectorDrawerOpen(false)}
          />
          <div className="fixed inset-y-0 right-0 z-50 w-[min(92vw,24rem)] xl:hidden">
            <TransparencyPanel
              turn={selectedTurn}
              onClose={() => setInspectorDrawerOpen(false)}
            />
          </div>
        </>
      )}
    </div>
  );
}

export default App;
