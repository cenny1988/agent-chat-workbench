export type AdapterKind = "spazicrm" | "ag-ui" | "mcp-http" | "generic-rest";

export type UserRole = "consultant" | "manager" | "admin" | "client_readonly";

export type AgentTopology = "single" | "multi";

export interface ProfileCapabilities {
  chat: boolean;
  transparency: boolean;
  multiTenantContext: boolean;
  billing: boolean;
  evals: boolean;
  mcpTools: boolean;
  streaming: boolean;
}

export interface RuntimeContext {
  tenantId: string;
  projectId: string;
  actorId: string;
  role: UserRole;
  topology: AgentTopology;
}

export interface QuickPrompt {
  label: string;
  prompt: string;
}

export interface AgentProfile {
  id: string;
  name: string;
  description: string;
  adapter: AdapterKind;
  baseUrl: string;
  chatPath: string;
  capabilities: ProfileCapabilities;
  defaultContext?: RuntimeContext;
  quickPrompts?: QuickPrompt[];
}

export interface NormalizedToolCall {
  toolName: string;
  domain: string;
  arguments: Record<string, unknown>;
  output: Record<string, unknown>;
  durationMs: number;
  ok: boolean;
  gatewayMode?: string;
}

export interface NormalizedCitation {
  docId: string;
  title: string;
  section: string;
  score: number;
  s3Uri: string;
  content: string;
  visibility?: string;
}

export interface NormalizedGuardrails {
  intervened: boolean;
  indirectInjectionNeutralized?: boolean;
  inputAction: string;
  outputAction: string;
  groundingScore: number;
  reason?: string;
  piiDetected?: string[];
  deniedTopics?: string[];
}

export interface NormalizedPendingApproval {
  id: string;
  summary: string;
  reason: string;
  requiredRole: "manager" | "admin";
  status: "pending" | "approved" | "rejected";
  decidedBy?: string | null;
  decisionComment?: string;
  payload: Record<string, unknown>;
  result?: Record<string, unknown> | null;
}

export interface NormalizedMemoryEvent {
  operation: string;
  scope: string;
  namespace: string;
  summary: string;
}

export interface NormalizedUsage {
  modelId: string;
  modelTier: string;
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  totalAwsCostEur: number;
  aiCredits: number;
  billableEur: number;
  marginGuardStatus: string;
  integrityHash?: string;
  routingAndCacheSavingsEur?: number;
}

export interface NormalizedAgentTurn {
  id: string;
  traceId?: string;
  timestamp: string;
  role: "user" | "assistant" | "error";
  content: string;
  appMode?: string;
  topology?: string;
  runtimeMs?: number;
  toolCalls: NormalizedToolCall[];
  citations: NormalizedCitation[];
  guardrails?: NormalizedGuardrails;
  pendingApproval?: NormalizedPendingApproval;
  memoryEvents: NormalizedMemoryEvent[];
  graphSteps: string[];
  usage?: NormalizedUsage;
}

export interface HealthStatus {
  ok: boolean;
  appMode?: string;
  agentTopology?: string;
  detail?: string;
}

export interface MarginGuardData {
  status: string;
  allowed: boolean;
  force_economy_tier: boolean;
  budget_utilization_pct: number;
  monthly_aws_spent_eur: number;
  monthly_aws_budget_eur: number;
  projected_gross_margin_pct: number;
  message: string;
}

export interface BillingSummaryData {
  tenant_id: string;
  tenant_name: string;
  project_id: string | null;
  billing_plan: string;
  monthly_fee_eur: number;
  included_credits: number;
  credit_overage_eur: number;
  cost_plus_margin_pct: number;
  total_requests: number;
  total_input_tokens: number;
  total_cached_input_tokens: number;
  total_output_tokens: number;
  total_tool_calls: number;
  total_kb_queries: number;
  total_ai_credits_used: number;
  overage_credits: number;
  aws_cost_breakdown_eur: Record<string, number>;
  total_aws_cost_eur: number;
  routing_and_cache_savings_eur: number;
  variable_billable_eur: number;
  total_invoice_preview_eur: number;
  gross_margin_eur: number;
  gross_margin_pct: number;
  margin_guard: MarginGuardData;
  chain_integrity_valid: boolean;
}

export interface BillingStatementRow {
  id: number;
  timestamp: string;
  trace_id: string;
  project_id: string;
  actor_id: string;
  model_tier: string;
  input_tokens: number;
  cached_input_tokens: number;
  output_tokens: number;
  tool_calls_count: number;
  kb_queries: number;
  total_aws_cost_eur: number;
  ai_credits: number;
  billable_eur: number;
  margin_guard_status: string;
  action_summary: string;
  integrity_hash: string;
}

export interface EvalCaseResultData {
  case_id: string;
  title: string;
  category: string;
  passed: boolean;
  tool_accuracy: number;
  grounding_score: number;
  citation_ok: boolean;
  isolation_ok: boolean;
  guardrail_ok: boolean;
  latency_ms: number;
  aws_cost_eur: number;
  called_tools: string[];
  failures: string[];
}

export interface EvalReportData {
  timestamp: string;
  app_mode: string;
  topology: string;
  total_cases: number;
  passed_cases: number;
  pass_rate_pct: number;
  metrics: Record<string, number>;
  quality_gates: Record<string, boolean>;
  all_gates_passed: boolean;
  results: EvalCaseResultData[];
}

export interface EvalComparisonData {
  timestamp: string;
  single: EvalReportData;
  multi: EvalReportData;
  deltas: Record<string, number>;
}

export type FinopsSimLevel = "warning_80" | "downgrade_economy" | "throttle" | "reset_month";
