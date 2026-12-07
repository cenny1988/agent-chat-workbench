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

    useWorkbenchStore.getState().selectProfile("mcp-http-template");
    expect(useWorkbenchStore.getState().getActiveBearerToken()).toBe("");

    const rawPersisted = localStorage.getItem("agent-chat-workbench-v1") ?? "";
    expect(rawPersisted).not.toContain("spazi-secret-jwt");
  });

  it("when switching from SpaziCRM to MCP profile updates activeView to mcp", () => {
    useWorkbenchStore.getState().setActiveView("billing");
    useWorkbenchStore.getState().selectProfile("mcp-http-template");

    expect(useWorkbenchStore.getState().activeProfileId).toBe("mcp-http-template");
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
});
