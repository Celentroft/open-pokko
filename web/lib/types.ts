export type TokenUsage = { input: number; output: number; total: number };

export type ToolCall = { id: string; name: string; arguments: string; extra?: unknown };

/** What one streamed model response produced, besides its visible text. */
export type StreamResult = { toolCalls?: ToolCall[]; usage?: TokenUsage | null };

/** A Pok's reply, as stored in the activity log. */
export type AgentReply = {
  from: string;
  text: string;
  reasoning: string;
  tools: any[];
  approvals: string[];
  model?: string;
  via?: string;
  outsider?: string;
  thinkMs?: number;
  waitMs?: number;
  ms?: number;
  tokens?: TokenUsage;
  notice?: string;
  error?: string;
};

export type HttpError = Error & { status?: number; retryAfter?: number | null; network?: boolean };
