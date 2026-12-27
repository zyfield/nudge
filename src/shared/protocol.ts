export type Tone = "formal" | "casual" | "concise" | "vivid";

export type PageContext = {
  title: string;
  heading?: string;
  before?: string;
  after?: string;
  /** The language the text around the selection is written in, e.g. "en" or "zh". */
  lang?: string;
  truncated: boolean;
};

export type Turn = { role: "user" | "assistant"; content: string };

export type ErrorCode =
  | "no_key"
  | "no_consent"
  | "invalid_endpoint"
  | "unauthorized"
  | "rate_limit"
  | "network"
  | "server"
  | "aborted";

export type Request =
  | { id: string; kind: "translate"; text: string; context: PageContext }
  | { id: string; kind: "polish"; text: string; context: PageContext; tone: Tone }
  | {
      id: string;
      kind: "write";
      gist: string;
      text: string;
      context: PageContext;
      draft?: string;
      tone?: Tone;
    }
  | {
      id: string;
      kind: "chat";
      text: string;
      context: PageContext;
      history: Turn[];
      question: string;
    }
  | { id: string; kind: "abort" }
  | { id: string; kind: "ping" };

export type Response =
  | { id: string; event: "delta"; text: string }
  | { id: string; event: "done"; finish?: string }
  | { id: string; event: "error"; code: ErrorCode; message?: string }
  | { id: string; event: "pong" };
