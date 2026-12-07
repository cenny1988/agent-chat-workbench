import type { McpToolCallResult, McpToolDefinition } from "../types/mcp";
import type {
  AgentProfile,
  AgentTopology,
  BillingStatementRow,
  BillingSummaryData,
  EvalComparisonData,
  EvalReportData,
  FinopsSimLevel,
  HealthStatus,
  NormalizedAgentTurn,
  NormalizedPendingApproval,
  RuntimeContext,
} from "../types/normalized";

export interface SendMessageInput {
  profile: AgentProfile;
  prompt: string;
  sessionId: string;
  context: RuntimeContext;
  bearerToken?: string;
  idempotencyKey?: string;
  onStreamDelta?: (chunk: string) => void;
}

export interface AdapterRequestAuth {
  profile: AgentProfile;
  context: RuntimeContext;
  bearerToken?: string;
}

export interface AgentAdapter {
  checkHealth(auth: AdapterRequestAuth): Promise<HealthStatus>;
  sendMessage(input: SendMessageInput): Promise<NormalizedAgentTurn>;
  getBillingSummary?(
    auth: AdapterRequestAuth,
    scopeProjectOnly: boolean,
  ): Promise<BillingSummaryData>;
  getBillingStatement?(
    auth: AdapterRequestAuth,
    scopeProjectOnly: boolean,
  ): Promise<{ chainIntegrityValid: boolean; items: BillingStatementRow[] }>;
  exportBillingCsv?(
    auth: AdapterRequestAuth,
    scopeProjectOnly: boolean,
  ): Promise<string>;
  simulateFinopsUsage?(
    auth: AdapterRequestAuth,
    level: FinopsSimLevel,
  ): Promise<BillingSummaryData>;
  decideApproval?(
    auth: AdapterRequestAuth,
    approvalId: string,
    decision: "approve" | "reject",
    comment?: string,
  ): Promise<NormalizedPendingApproval>;
  runEvaluation?(
    auth: AdapterRequestAuth,
    topology: AgentTopology,
  ): Promise<EvalReportData>;
  compareEvaluations?(auth: AdapterRequestAuth): Promise<EvalComparisonData>;
  getLatestEvaluation?(auth: AdapterRequestAuth): Promise<EvalReportData | null>;
  listMcpTools?(auth: AdapterRequestAuth): Promise<McpToolDefinition[]>;
  callMcpTool?(
    auth: AdapterRequestAuth,
    toolName: string,
    args: Record<string, unknown>,
  ): Promise<McpToolCallResult>;
}
