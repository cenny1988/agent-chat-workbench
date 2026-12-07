export interface McpToolSchemaProperty {
  type?: string;
  description?: string;
  enum?: string[];
  default?: unknown;
}

export interface McpToolDefinition {
  name: string;
  description?: string;
  inputSchema?: {
    type?: string;
    properties?: Record<string, McpToolSchemaProperty>;
    required?: string[];
  };
}

export interface McpToolCallResult {
  ok: boolean;
  toolName: string;
  durationMs: number;
  content: unknown;
  raw?: unknown;
  error?: string;
}
