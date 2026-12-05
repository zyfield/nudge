import type { Turn } from "../shared/protocol";

const LIMIT = 8;

/** Keeps the recent turns of one card's follow-up conversation. */
export class ChatSession {
  private turns: Turn[] = [];

  append(role: Turn["role"], content: string): void {
    if (!content.trim()) return;
    this.turns.push({ role, content });
  }

  history(): Turn[] {
    return this.turns.slice(-LIMIT);
  }

  reset(): void {
    this.turns = [];
  }
}
