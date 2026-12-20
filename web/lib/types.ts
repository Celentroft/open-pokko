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
  /** The Pok claimed it did something, but no tool ever did it (see lib/server/promises.ts). */
  unkept?: string;
  /** Same claim, but it really did it once reminded. */
  kept?: boolean;
  /** Set when a backup provider answered instead of the main one. */
  /** Documents quoted in the text, in order of appearance. */
  sources?: { id: string; name: string; page: number; paged: boolean; pages: number }[];
  relay?: { from: string; to: string; why: string };
  error?: string;
};

export type HttpError = Error & { status?: number; retryAfter?: number | null; network?: boolean };
