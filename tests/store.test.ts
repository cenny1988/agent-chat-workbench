import { beforeEach, describe, expect, it } from "vitest";
import { useWorkbenchStore } from "../src/store/workbenchStore";

describe("Workbench Store", () => {
  beforeEach(() => {
    localStorage.clear();
    useWorkbenchStore.getState().selectProfile("spazicrm-local");
    useWorkbenchStore.getState().setBearerToken("", "spazicrm-local");
  });

  it("when setting bearerToken isolates it per profile and does not persist to localStorage", () => {
    useWorkbenchStore.getState().setBearerToken("spazi-secret-jwt", "spazicrm-local");
    expect(useWorkbenchStore.getState().getActiveBearerToken()).toBe("spazi-secret-jwt");

    useWorkbenchStore.getState().selectProfile("apigw-catalog-mcp");
    expect(useWorkbenchStore.getState().getActiveBearerToken()).toBe("");

    const rawPersisted = localStorage.getItem("agent-chat-workbench-v1") ?? "";
    expect(rawPersisted).not.toContain("spazi-secret-jwt");
  });

  it("when switching from SpaziCRM to MCP profile updates activeView to mcp", () => {
    useWorkbenchStore.getState().setActiveView("billing");
    useWorkbenchStore.getState().selectProfile("apigw-catalog-mcp");

    expect(useWorkbenchStore.getState().activeProfileId).toBe("apigw-catalog-mcp");
    expect(useWorkbenchStore.getState().activeView).toBe("mcp");
  });

  it("when removing active MCP profile reconciles activeView to supported view", () => {
    useWorkbenchStore.getState().addProfile({
      id: "custom-mcp-test",
      name: "Custom MCP",
      description: "Temp",
      adapter: "mcp-http",
      baseUrl: "http://localhost:9999",
      chatPath: "/mcp",
      capabilities: {
        chat: true,
        transparency: true,
        multiTenantContext: false,
        billing: false,
        evals: false,
        mcpTools: true,
        streaming: false,
      },
    });
    expect(useWorkbenchStore.getState().activeView).toBe("mcp");

    useWorkbenchStore.getState().removeProfile("custom-mcp-test");
    expect(useWorkbenchStore.getState().activeProfileId).toBe("spazicrm-local");
    expect(useWorkbenchStore.getState().activeView).toBe("chat");
  });

  it("when updating turn approval mutates only target turn pendingApproval", () => {
    useWorkbenchStore.getState().startNewSession();
    useWorkbenchStore.getState().appendTurn("spazicrm-local", {
      id: "turn-hitl",
      timestamp: new Date().toISOString(),
      role: "assistant",
      content: "In attesa",
      toolCalls: [],
      citations: [],
      memoryEvents: [],
      graphSteps: [],
      pendingApproval: {
        id: "APR-1",
        summary: "Offerta",
        reason: "Sconto 8%",
        requiredRole: "manager",
        status: "pending",
        payload: {},
      },
    });

    useWorkbenchStore.getState().updateTurnApproval("spazicrm-local", "turn-hitl", {
      id: "APR-1",
      summary: "Offerta",
      reason: "Sconto 8%",
      requiredRole: "manager",
      status: "rejected",
      decidedBy: "manager-anna",
      payload: {},
    });

    const updated = useWorkbenchStore.getState().turnsByProfile["spazicrm-local"]?.find(
      (t) => t.id === "turn-hitl",
    );
    expect(updated?.pendingApproval?.status).toBe("rejected");
    expect(updated?.pendingApproval?.decidedBy).toBe("manager-anna");
  });

  it("when rehydrating v1 persisted profiles merges latest DEFAULT_PROFILES and keeps custom profiles", async () => {
    localStorage.setItem(
      "agent-chat-workbench-v1",
      JSON.stringify({
        state: {
          profiles: [
            {
              id: "spazicrm-local",
              name: "Old SpaziCRM v1",
              description: "Old",
              adapter: "spazicrm",
              baseUrl: "http://127.0.0.1:8000",
              chatPath: "/api/v1/chat",
              capabilities: {
                chat: true,
                transparency: true,
                multiTenantContext: true,
                billing: true,
                evals: true,
                mcpTools: false,
                streaming: false,
              },
              quickPrompts: [{ label: "Old only", prompt: "old" }],
            },
            {
              id: "custom-user-1",
              name: "My Custom Agent",
              description: "Custom",
              adapter: "generic-rest",
              baseUrl: "http://127.0.0.1:9000",
              chatPath: "/chat",
              capabilities: {
                chat: true,
                transparency: false,
                multiTenantContext: false,
                billing: false,
                evals: false,
                mcpTools: false,
                streaming: false,
              },
            },
          ],
          activeProfileId: "spazicrm-local",
        },
        version: 0,
      }),
    );

    await useWorkbenchStore.persist.rehydrate();
    const profiles = useWorkbenchStore.getState().profiles;
    expect(profiles.some((p) => p.id === "apigw-catalog-mcp")).toBe(true);
    expect(profiles.some((p) => p.id === "custom-user-1")).toBe(true);
    const spazi = profiles.find((p) => p.id === "spazicrm-local");
    expect((spazi?.quickPrompts?.length ?? 0) > 7).toBe(true);
  });
});
