import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DEFAULT_PROFILES } from "../adapters/registry";
import type {
  AgentProfile,
  NormalizedAgentTurn,
  NormalizedPendingApproval,
  RuntimeContext,
} from "../types/normalized";

export type WorkbenchView = "chat" | "billing" | "evals" | "mcp";

const DEFAULT_CONTEXT: RuntimeContext = {
  tenantId: "agenzia-milano",
  projectId: "proj-milano-uffici",
  actorId: "consultant-luca",
  role: "manager",
  topology: "single",
};

function resolveSupportedView(currentView: WorkbenchView, profile: AgentProfile): WorkbenchView {
  if (profile.adapter === "mcp-http" && !profile.capabilities.billing && currentView !== "chat") {
    return "mcp";
  }
  if (currentView === "billing" && !profile.capabilities.billing) return "chat";
  if (currentView === "evals" && !profile.capabilities.evals) return "chat";
  if (currentView === "mcp" && !profile.capabilities.mcpTools) return "chat";
  return currentView;
}

interface WorkbenchState {
  profiles: AgentProfile[];
  activeProfileId: string;
  activeView: WorkbenchView;
  context: RuntimeContext;
  bearerTokensByProfile: Record<string, string>;
  authRevision: number;
  sessionId: string;
  turnsByProfile: Record<string, NormalizedAgentTurn[]>;
  selectedTurnId: string | null;

  selectProfile: (profileId: string) => void;
  addProfile: (profile: AgentProfile) => void;
  removeProfile: (profileId: string) => void;
  setActiveView: (view: WorkbenchView) => void;
  updateContext: (patch: Partial<RuntimeContext>) => void;
  setBearerToken: (token: string, profileId?: string) => void;
  getActiveBearerToken: () => string;
  appendTurn: (profileId: string, turn: NormalizedAgentTurn) => void;
  updateTurnApproval: (profileId: string, turnId: string, approval: NormalizedPendingApproval) => void;
  startNewSession: () => void;
  selectTurn: (turnId: string | null) => void;
}

export const useWorkbenchStore = create<WorkbenchState>()(
  persist(
    (set, get) => ({
      profiles: DEFAULT_PROFILES,
      activeProfileId: DEFAULT_PROFILES[0].id,
      activeView: "chat",
      context: DEFAULT_PROFILES[0].defaultContext ?? DEFAULT_CONTEXT,
      bearerTokensByProfile: {},
      authRevision: 0,
      sessionId: "web-session-1",
      turnsByProfile: {},
      selectedTurnId: null,

      selectProfile: (profileId) => {
        const profile = get().profiles.find((p) => p.id === profileId);
        if (!profile) return;
        const turns = get().turnsByProfile[profileId] ?? [];
        const lastAssistant = [...turns].reverse().find((t) => t.role === "assistant");
        const nextView =
          profile.adapter === "mcp-http"
            ? "mcp"
            : resolveSupportedView(get().activeView, profile);

        set({
          activeProfileId: profileId,
          activeView: nextView,
          context: profile.defaultContext ?? get().context,
          selectedTurnId: lastAssistant?.id ?? null,
        });
      },

      addProfile: (profile) => {
        set((state) => ({
          profiles: [...state.profiles, profile],
          activeProfileId: profile.id,
          activeView: profile.adapter === "mcp-http" ? "mcp" : "chat",
          selectedTurnId: null,
        }));
      },

      removeProfile: (profileId) => {
        set((state) => {
          const remaining = state.profiles.filter((p) => p.id !== profileId);
          if (remaining.length === 0) return state;
          const nextProfile =
            state.activeProfileId === profileId
              ? remaining[0]
              : remaining.find((p) => p.id === state.activeProfileId) ?? remaining[0];
          const restTokens = { ...state.bearerTokensByProfile };
          delete restTokens[profileId];
          const nextTurns = state.turnsByProfile[nextProfile.id] ?? [];
          const lastAssistant = [...nextTurns].reverse().find((t) => t.role === "assistant");

          return {
            profiles: remaining,
            activeProfileId: nextProfile.id,
            activeView: resolveSupportedView(state.activeView, nextProfile),
            bearerTokensByProfile: restTokens,
            authRevision: state.authRevision + 1,
            selectedTurnId: lastAssistant?.id ?? null,
          };
        });
      },

      setActiveView: (view) => set({ activeView: view }),

      updateContext: (patch) =>
        set((state) => ({
          context: { ...state.context, ...patch },
        })),

      setBearerToken: (token, profileId) =>
        set((state) => {
          const targetId = profileId ?? state.activeProfileId;
          return {
            bearerTokensByProfile: {
              ...state.bearerTokensByProfile,
              [targetId]: token,
            },
            authRevision: state.authRevision + 1,
          };
        }),

      getActiveBearerToken: () => {
        const state = get();
        return state.bearerTokensByProfile[state.activeProfileId] ?? "";
      },

      appendTurn: (profileId, turn) =>
        set((state) => {
          const current = state.turnsByProfile[profileId] ?? [];
          return {
            turnsByProfile: {
              ...state.turnsByProfile,
              [profileId]: [...current, turn],
            },
            selectedTurnId: turn.role === "assistant" ? turn.id : state.selectedTurnId,
          };
        }),

      updateTurnApproval: (profileId, turnId, approval) =>
        set((state) => {
          const current = state.turnsByProfile[profileId] ?? [];
          return {
            turnsByProfile: {
              ...state.turnsByProfile,
              [profileId]: current.map((t) =>
                t.id === turnId ? { ...t, pendingApproval: approval } : t,
              ),
            },
          };
        }),

      startNewSession: () => {
        const newSessionId = `web-session-${Date.now().toString(36)}`;
        set((state) => ({
          sessionId: newSessionId,
          turnsByProfile: {
            ...state.turnsByProfile,
            [state.activeProfileId]: [],
          },
          selectedTurnId: null,
        }));
      },

      selectTurn: (turnId) => set({ selectedTurnId: turnId }),
    }),
    {
      name: "agent-chat-workbench-v1",
      partialize: (state) => ({
        profiles: state.profiles,
        activeProfileId: state.activeProfileId,
        context: state.context,
      }),
      merge: (persisted, current) => {
        const saved = persisted as Partial<WorkbenchState> | undefined;
        const customProfiles = (saved?.profiles ?? []).filter((p) => p.id.startsWith("custom-"));
        const mergedProfiles = [...DEFAULT_PROFILES, ...customProfiles];
        const validActiveId = mergedProfiles.some((p) => p.id === saved?.activeProfileId)
          ? (saved?.activeProfileId as string)
          : current.activeProfileId;
        return {
          ...current,
          ...saved,
          profiles: mergedProfiles,
          activeProfileId: validActiveId,
        };
      },
    },
  ),
);
