const MARKER = "解释：";
const PREFIX = /^\s*译文：\s*/;

/**
 * Splits a streamed reply into the translation and explanation sections.
 * The marker may arrive split across chunks, so every push re-scans the
 * accumulated buffer; text that was provisionally part of the translation
 * moves to the explanation once the marker completes.
 */
export class SectionSplitter {
  private buffer = "";

  push(text: string): void {
    this.buffer += text;
  }

  get translation(): string {
    const index = this.buffer.indexOf(MARKER);
    const raw = index === -1 ? this.buffer : this.buffer.slice(0, index);
    return raw.replace(PREFIX, "").trim();
  }

  get explanation(): string {
    const index = this.buffer.indexOf(MARKER);
    return index === -1 ? "" : this.buffer.slice(index + MARKER.length).trim();
  }
}
