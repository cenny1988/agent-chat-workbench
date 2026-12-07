import { useState } from "react";
import {
  Activity,
  Bot,
  CheckCircle2,
  Coins,
  FlaskConical,
  KeyRound,
  MessageSquare,
  Plus,
  Shield,
  Trash2,
  Wrench,
  X,
  XCircle,
} from "lucide-react";
import { isValidHttpUrl } from "../adapters/http";
import type { AdapterKind, AgentProfile, AgentTopology, HealthStatus, UserRole } from "../types/normalized";
import { useWorkbenchStore, type WorkbenchView } from "../store/workbenchStore";
import { Badge, Button, Input, Select } from "./ui/primitives";
import { cn } from "../lib/cn";

interface SidebarProps {
  activeProfile: AgentProfile;
  health?: HealthStatus;
  healthLoading: boolean;
  onRetryHealth?: () => void;
  onClose?: () => void;
}

const TENANT_PROJECT_PRESETS = [
  { label: "Milano - Uffici (default)", tenantId: "agenzia-milano", projectId: "proj-milano-uffici" },
  { label: "Milano - Luxury (progetto riservato)", tenantId: "agenzia-milano", projectId: "proj-milano-luxury" },
  { label: "Roma - Immobili (altro tenant)", tenantId: "agenzia-roma", projectId: "proj-roma-immobili" },
];

export function Sidebar({ activeProfile, health, healthLoading, onRetryHealth, onClose }: SidebarProps) {
  const {
    profiles,
    activeProfileId,
    activeView,
    context,
    bearerTokensByProfile,
    selectProfile,
    addProfile,
    removeProfile,
    setActiveView,
    updateContext,
    setBearerToken,
  } = useWorkbenchStore();

  const activeBearerToken = bearerTokensByProfile[activeProfileId] ?? "";
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newUrl, setNewUrl] = useState("http://127.0.0.1:8080");
  const [newPath, setNewPath] = useState("/chat");
  const [newAdapter, setNewAdapter] = useState<AdapterKind>("generic-rest");
  const [urlError, setUrlError] = useState<string | null>(null);

  const handleCreateProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newUrl.trim()) return;
    if (!isValidHttpUrl(newUrl.trim())) {
      setUrlError("Inserisci un URL valido con protocollo http:// o https://");
      return;
    }
    setUrlError(null);
    const isMcp = newAdapter === "mcp-http";
    const isSpazi = newAdapter === "spazicrm";
    const profile: AgentProfile = {
      id: `custom-${Date.now().toString(36)}`,
      name: newName.trim(),
      description: `Connessione ${newAdapter} su ${newUrl.trim()}`,
      adapter: newAdapter,
      baseUrl: newUrl.trim(),
      chatPath: newPath.trim() || (isMcp ? "/mcp" : isSpazi ? "/api/v1/chat" : "/chat"),
      capabilities: {
        chat: true,
        transparency: isSpazi || newAdapter === "ag-ui" || isMcp,
        multiTenantContext: isSpazi,
        billing: isSpazi,
        evals: isSpazi,
        mcpTools: isMcp,
        streaming: newAdapter === "ag-ui",
      },
    };
    addProfile(profile);
    setNewName("");
    setShowAddForm(false);
  };

  const navItems: Array<{
    id: WorkbenchView;
    label: string;
    icon: typeof MessageSquare;
    visible: boolean;
  }> = [
    { id: "chat", label: "Chat & Inspector", icon: MessageSquare, visible: activeProfile.capabilities.chat },
    { id: "billing", label: "FinOps & Billing", icon: Coins, visible: activeProfile.capabilities.billing },
    { id: "evals", label: "Eval Scorecard", icon: FlaskConical, visible: activeProfile.capabilities.evals },
    { id: "mcp", label: "MCP Explorer", icon: Wrench, visible: activeProfile.capabilities.mcpTools },
  ];

  const agentProfiles = profiles.filter((p) => p.adapter !== "mcp-http");
  const mcpProfiles = profiles.filter((p) => p.adapter === "mcp-http");

  const openAddFormFor = (adapter: AdapterKind) => {
    setNewAdapter(adapter);
    setNewPath(
      adapter === "mcp-http"
        ? "/mcp"
        : adapter === "spazicrm"
          ? "/api/v1/chat"
          : adapter === "ag-ui"
            ? "/ag-ui"
            : "/chat",
    );
    setShowAddForm(true);
  };

  const renderProfileCard = (prof: AgentProfile) => {
    const selected = prof.id === activeProfileId;
    return (
      <div
        key={prof.id}
        className={cn(
          "group flex items-start justify-between rounded-lg border p-2.5 transition-colors",
          selected
            ? "border-sky-500/40 bg-slate-900"
            : "border-slate-800/80 bg-slate-950 hover:border-slate-700",
        )}
      >
        <button
          type="button"
          onClick={() => {
            selectProfile(prof.id);
            onClose?.();
          }}
          className="min-w-0 flex-1 text-left cursor-pointer"
        >
          <div className="truncate text-xs font-semibold text-slate-100">{prof.name}</div>
          <div className="mt-0.5 truncate text-[11px] text-slate-400">
            {prof.baseUrl || prof.chatPath}
          </div>
          <div className="mt-1">
            <Badge tone={selected ? "info" : "neutral"}>{prof.adapter}</Badge>
          </div>
        </button>
        {prof.id.startsWith("custom-") && (
          <button
            type="button"
            onClick={() => removeProfile(prof.id)}
            className="ml-1 rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-rose-400 cursor-pointer"
            aria-label={`Rimuovi ${prof.name}`}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    );
  };

  const currentPresetValue = `${context.tenantId}|${context.projectId}`;

  return (
    <aside className="flex h-full w-full flex-col border-r border-slate-800 bg-slate-950/95">
      <div className="border-b border-slate-800 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
              <Bot className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold tracking-tight text-slate-100">Agent Chat Workbench</h1>
              <p className="truncate text-[11px] text-slate-400">Multi-Agent & MCP Console</p>
            </div>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Chiudi menu"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 lg:hidden cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="mt-3 rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-slate-300">
              <Activity className="h-3.5 w-3.5 text-slate-400" />
              Stato backend
            </span>
            {healthLoading ? (
              <Badge tone="neutral">Verifica...</Badge>
            ) : health?.ok ? (
              <Badge tone="success">
                <CheckCircle2 className="h-3 w-3" />
                {health.appMode ?? "Online"}
              </Badge>
            ) : (
              <button
                type="button"
                onClick={onRetryHealth}
                title={health?.detail || "Clicca per riprovare"}
                className="cursor-pointer"
              >
                <Badge tone="danger">
                  <XCircle className="h-3 w-3" />
                  Offline
                </Badge>
              </button>
            )}
          </div>
          {!healthLoading && health && !health.ok && health.detail && (
            <p className="mt-1 truncate text-[10px] text-rose-300/90" title={health.detail}>
              {health.detail}
            </p>
          )}
        </div>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto p-3.5">
        <section>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Viste
            </span>
          </div>
          <nav className="space-y-1">
            {navItems
              .filter((item) => item.visible)
              .map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveView(item.id);
                      onClose?.();
                    }}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors cursor-pointer",
                      active
                        ? "bg-sky-500/15 font-medium text-sky-300 border border-sky-500/30"
                        : "text-slate-300 hover:bg-slate-900",
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </button>
                );
              })}
          </nav>
        </section>

        <section>
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <Bot className="h-3.5 w-3.5 text-sky-400" />
              Agenti ({agentProfiles.length})
            </span>
            <button
              type="button"
              onClick={() => (showAddForm ? setShowAddForm(false) : openAddFormFor("generic-rest"))}
              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-sky-300 cursor-pointer"
              title="Aggiungi agente"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-1.5">{agentProfiles.map(renderProfileCard)}</div>
        </section>

        <section className="border-t border-slate-800/80 pt-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <Wrench className="h-3.5 w-3.5 text-amber-400" />
              MCP Server ({mcpProfiles.length})
            </span>
            <button
              type="button"
              onClick={() => (showAddForm ? setShowAddForm(false) : openAddFormFor("mcp-http"))}
              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-sky-300 cursor-pointer"
              title="Aggiungi MCP Server"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-1.5">{mcpProfiles.map(renderProfileCard)}</div>

          {showAddForm && (
            <form
              onSubmit={handleCreateProfile}
              className="mt-2.5 space-y-2 rounded-lg border border-slate-800 bg-slate-900/90 p-2.5"
            >
              <Input
                placeholder="Nome profilo (es. Travel Agent)"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
              />
              <Select
                value={newAdapter}
                onChange={(e) => {
                  const val = e.target.value as AdapterKind;
                  setNewAdapter(val);
                  setNewPath(
                    val === "mcp-http" ? "/mcp" : val === "spazicrm" ? "/api/v1/chat" : val === "ag-ui" ? "/ag-ui" : "/chat",
                  );
                }}
              >
                <option value="spazicrm">SpaziCRM Transparency</option>
                <option value="ag-ui">AG-UI (SSE)</option>
                <option value="mcp-http">MCP Streamable-HTTP</option>
                <option value="generic-rest">Generic REST</option>
              </Select>
              <Input
                placeholder="Base URL (es. http://127.0.0.1:8080)"
                value={newUrl}
                onChange={(e) => {
                  setNewUrl(e.target.value);
                  setUrlError(null);
                }}
                required
              />
              {urlError && <p className="text-[11px] text-rose-400">{urlError}</p>}
              <Input
                placeholder="Endpoint path (es. /chat)"
                value={newPath}
                onChange={(e) => setNewPath(e.target.value)}
              />
              <div className="flex justify-end gap-1.5">
                <Button type="button" variant="ghost" size="sm" onClick={() => setShowAddForm(false)}>
                  Annulla
                </Button>
                <Button type="submit" size="sm">
                  Salva
                </Button>
              </div>
            </form>
          )}
        </section>

        {activeProfile.capabilities.multiTenantContext && (
          <section className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-900/50 p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-400">
              <Shield className="h-3.5 w-3.5" />
              Contesto Identità & Tenant
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-slate-400">Tenant / Progetto</label>
              <Select
                aria-label="Tenant e Progetto"
                value={currentPresetValue}
                onChange={(e) => {
                  const [tenantId, projectId] = e.target.value.split("|");
                  updateContext({ tenantId, projectId });
                }}
              >
                {TENANT_PROJECT_PRESETS.map((preset) => (
                  <option key={`${preset.tenantId}|${preset.projectId}`} value={`${preset.tenantId}|${preset.projectId}`}>
                    {preset.label}
                  </option>
                ))}
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">Ruolo RBAC</label>
                <Select
                  aria-label="Ruolo RBAC"
                  value={context.role}
                  onChange={(e) => updateContext({ role: e.target.value as UserRole })}
                >
                  <option value="consultant">consultant</option>
                  <option value="manager">manager</option>
                  <option value="admin">admin</option>
                  <option value="client_readonly">client_readonly</option>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">Topologia</label>
                <Select
                  aria-label="Topologia LangGraph"
                  value={context.topology}
                  onChange={(e) => updateContext({ topology: e.target.value as AgentTopology })}
                >
                  <option value="single">single</option>
                  <option value="multi">multi</option>
                </Select>
              </div>
            </div>

          </section>
        )}

        <section className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-900/50 p-3">
          <label className="flex items-center gap-1 text-[11px] font-medium text-slate-300">
            <KeyRound className="h-3 w-3 text-sky-400" />
            Bearer JWT per questo profilo (solo memoria)
          </label>
          <Input
            type="password"
            placeholder="Isolato per profilo, mai in localStorage"
            value={activeBearerToken}
            onChange={(e) => setBearerToken(e.target.value, activeProfileId)}
          />
        </section>
      </div>
    </aside>
  );
}
