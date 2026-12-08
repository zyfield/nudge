import { TONES, TONE_LABEL } from "../../shared/prompts";
import type { Tone } from "../../shared/protocol";
import { errorCopy } from "../error-copy";
import { cardPlacement } from "../position";
import { SectionSplitter } from "../stream-parse";
import { el, icon, PATHS } from "./host";

export type CardMode = "translate" | "polish" | "write";

export type CardHandlers = {
  onClose(): void;
  onSubmit(question: string): void;
  onTone(tone: Tone): void;
  onReplace(): void;
  onRetry(): void;
  onOpenOptions(): void;
  onWriteSubmit(gist: string, tone: Tone | null): void;
  onWriteTone(tone: Tone | null): void;
  onInsertWrite(): void;
};

type Anchor = { x: number; y: number; w: number; h: number };

export class Card {
  readonly el: HTMLDivElement;
  private readonly head: HTMLDivElement;
  private readonly quoteEl: HTMLDivElement;
  private body: HTMLDivElement;
  private foot: HTMLDivElement;
  private hint: HTMLDivElement;

  private mode: CardMode = "translate";
  private splitter = new SectionSplitter();
  private polishText = "";
  private newEl: HTMLDivElement | null = null;
  private transEl: HTMLDivElement | null = null;
  private explEl: HTMLDivElement | null = null;
  private explBlock: HTMLDivElement | null = null;
  private replaceBtn: HTMLButtonElement | null = null;
  private toneButtons = new Map<Tone, HTMLButtonElement>();
  private input: HTMLInputElement | null = null;
  private sendBtn: HTMLButtonElement | null = null;
  private rect: DOMRect | null = null;
  private anchor: Anchor | null = null;
  private streaming = false;
  private chatting = false;
  private finishReason: string | undefined;
  private polishSkeleton: HTMLElement | null = null;
  private positionTimer: number | undefined;
  private writeText = "";
  private writeInput: HTMLTextAreaElement | null = null;
  private writeOut: HTMLDivElement | null = null;
  private writeSkeleton: HTMLElement | null = null;
  private insertBtn: HTMLButtonElement | null = null;
  private writeHasSelection = false;
  private writeTone: Tone | null = null;

  constructor(private readonly handlers: CardHandlers) {
    this.el = el("div", "card");
    this.el.style.display = "none";
    this.el.addEventListener("mousedown", (event) => event.stopPropagation());

    const mark = icon(PATHS.brand, "0 0 32 32");
    mark.classList.add("mark");
    this.quoteEl = el("div", "quote");
    this.head = el("div", "card-hd");
    this.head.append(mark, this.quoteEl);

    this.body = el("div", "card-bd");
    this.hint = el("div", "hint");
    this.foot = el("div", "card-ft");

    this.el.append(this.head, this.body, this.hint, this.foot);
  }

  get isOpen(): boolean {
    return this.el.style.display !== "none";
  }

  contains(node: Node | null): boolean {
    return node !== null && this.el.contains(node);
  }

  open(mode: CardMode, quote: string, rect: DOMRect, toolbar: Anchor): void {
    this.mode = mode;
    this.rect = rect;
    this.anchor = toolbar;
    this.splitter = new SectionSplitter();
    this.polishText = "";
    this.streaming = false;
    this.chatting = false;
    this.polishSkeleton = null;
    this.finishReason = undefined;
    this.writeText = "";
    this.writeInput = null;
    this.writeOut = null;
    this.writeSkeleton = null;
    this.insertBtn = null;
    this.writeHasSelection = false;
    this.writeTone = null;

    this.quoteEl.textContent = quote;
    this.body.replaceChildren();
    this.foot.replaceChildren();
    this.toneButtons.clear();
    this.replaceBtn = null;
    this.transEl = null;
    this.explEl = null;
    this.explBlock = null;
    this.newEl = null;
    this.input = null;
    this.sendBtn = null;

    if (mode === "write") {
      this.writeHasSelection = quote.length > 0;
      this.buildWrite(quote);
      this.el.style.display = "flex";
      this.reposition(rect, toolbar);
      window.setTimeout(() => {
        const area = this.writeInput;
        if (!area) return;
        area.focus();
        area.setSelectionRange(area.value.length, area.value.length);
      }, 0);
      return;
    }

    if (mode === "translate") this.buildTranslate();
    else this.buildPolish();

    this.setLoading();
    this.el.style.display = "flex";
    this.reposition(rect, toolbar);
  }

  private buildTranslate(): void {
    this.hint.textContent = "结合本页上下文，不是逐字直译";

    this.transEl = el("div", "trans");
    this.explEl = el("div", "expl");
    const transBlock = el("div", "block");
    transBlock.append(el("div", "label", "译文"), this.transEl);
    this.explBlock = el("div", "block");
    this.explBlock.append(el("div", "label", "解释"), this.explEl);
    this.explBlock.style.display = "none";
    this.body.append(transBlock, this.explBlock);

    this.input = el("input", "input");
    this.input.type = "text";
    this.input.placeholder = "继续追问，比如「举个例子」";
    this.input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") this.submit();
    });
    this.sendBtn = el("button", "send");
    this.sendBtn.type = "button";
    this.sendBtn.setAttribute("aria-label", "发送");
    this.sendBtn.append(icon(PATHS.arrowUp));
    this.sendBtn.addEventListener("click", () => this.submit());
    this.foot.append(this.input, this.sendBtn);
  }

  private buildPolish(): void {
    this.hint.textContent = "只改措辞，不改意思；替换前先看对照";
    // The 原文 block already shows the selection, so the header carries the
    // action name instead of repeating it.
    this.quoteEl.textContent = "润色并替换";

    const orig = el("div", "orig");
    const origBlock = el("div", "block");
    origBlock.append(el("div", "label", "原文"), orig);

    this.newEl = el("div", "new");
    const panel = el("div", "panel");
    panel.append(this.newEl);
    const newBlock = el("div", "block");
    newBlock.append(el("div", "label", "改写"), panel);

    this.body.append(origBlock, newBlock);
    // The original text is the quote itself; keep only two lines of it here.
    orig.textContent = this.quoteEl.textContent ?? "";

    this.body.append(this.toneRow((tone) => this.handlers.onTone(tone)));

    this.replaceBtn = el("button", "btn primary", "替换");
    this.replaceBtn.type = "button";
    this.replaceBtn.addEventListener("click", () => this.handlers.onReplace());
    const cancel = el("button", "btn text", "取消");
    cancel.type = "button";
    cancel.addEventListener("click", () => this.handlers.onClose());
    this.foot.append(this.replaceBtn, cancel);
  }

  private buildWrite(quote: string): void {
    this.quoteEl.textContent = quote ? "帮我写 · 替换选中的文字" : "帮我写";
    this.hint.textContent = quote
      ? "默认填入选中的文字，可改；只会替换这一段"
      : "结合本页上下文；生成后先检查，再插入";
    const label = el("div", "label", "想写什么");
    const area = el("textarea", "write-input");
    area.rows = 4;
    area.setAttribute("aria-label", "想写什么");
    area.placeholder = "写下想说的内容或大意，比如：谢谢对方的解释，说明我们下周三才能上线。";
    area.value = quote;
    this.writeInput = area;

    const generate = el("button", "btn primary", "生成");
    generate.type = "button";
    generate.disabled = !area.value.trim();
    area.addEventListener("input", () => {
      generate.disabled = !area.value.trim();
    });
    area.addEventListener("keydown", (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        this.submitWrite();
      }
    });
    generate.addEventListener("click", () => this.submitWrite());

    const cancel = el("button", "btn text", "取消");
    cancel.type = "button";
    cancel.addEventListener("click", () => this.handlers.onClose());

    this.body.append(label, area, this.toneRow((tone) => this.pickWriteTone(tone, false)));
    this.foot.append(generate, cancel);
  }

  /** The tone row shared by polish and write; the caller owns what a pick means. */
  private toneRow(pick: (tone: Tone) => void): HTMLDivElement {
    const chips = el("div", "chips");
    chips.append(el("div", "label", "语气"));
    for (const tone of TONES) {
      const chip = el("button", "chip", TONE_LABEL[tone]);
      chip.type = "button";
      chip.setAttribute("aria-pressed", "false");
      chip.addEventListener("click", () => pick(tone));
      this.toneButtons.set(tone, chip);
      chips.append(chip);
    }
    return chips;
  }

  /**
   * Write starts neutral, so a pick toggles: tapping the pressed tone clears it.
   * On the draft a pick rewrites it in place; on the form it just remembers the
   * choice for the next generation.
   */
  private pickWriteTone(tone: Tone, regenerate: boolean): void {
    this.writeTone = this.writeTone === tone ? null : tone;
    this.setTone(this.writeTone);
    if (regenerate) this.handlers.onWriteTone(this.writeTone);
  }

  private submitWrite(): void {
    const gist = this.writeInput?.value.trim() ?? "";
    if (!gist || this.streaming) return;
    this.handlers.onWriteSubmit(gist, this.writeTone);
  }

  /** Replace the gist form with the streaming draft. */
  startWriteAnswer(gist: string, tone: Tone | null = null): void {
    this.writeText = "";
    this.writeTone = tone;
    this.writeSkeleton = null;
    this.body.replaceChildren();
    this.toneButtons.clear();

    this.writeOut = el("div", "trans");
    const block = el("div", "block");
    block.append(el("div", "label", "草稿"), this.writeOut);
    this.body.append(block, this.toneRow((next) => this.pickWriteTone(next, true)));
    this.setTone(this.writeTone);

    const skeleton = el("div", "skeleton");
    skeleton.append(el("i"), el("i"), el("i"));
    this.writeOut.append(skeleton);
    this.writeSkeleton = skeleton;

    this.hint.textContent = "正在结合页面上下文生成…";
    this.foot.replaceChildren();
    this.insertBtn = el("button", "btn primary", this.writeHasSelection ? "替换" : "插入");
    this.insertBtn.type = "button";
    this.insertBtn.disabled = true;
    this.insertBtn.addEventListener("click", () => this.handlers.onInsertWrite());
    const cancel = el("button", "btn text", "取消");
    cancel.type = "button";
    cancel.addEventListener("click", () => this.handlers.onClose());
    this.foot.append(this.insertBtn, cancel);

    this.streaming = true;
    this.setBusy(true);
    this.scheduleReposition();
  }

  setLoading(): void {
    this.streaming = true;
    this.setBusy(true);

    if (this.mode === "polish" && this.newEl) {
      const skeleton = el("div", "skeleton");
      skeleton.append(el("i"), el("i"), el("i"));
      this.newEl.replaceChildren(skeleton);
      this.polishSkeleton = skeleton;
      return;
    }

    const skeleton = el("div", "skeleton");
    skeleton.append(el("i"), el("i"), el("i"));
    this.body.replaceChildren(skeleton);
  }

  private setBusy(busy: boolean): void {
    if (this.sendBtn) this.sendBtn.disabled = busy;
    if (this.input) this.input.disabled = busy;
    if (busy && this.replaceBtn) this.replaceBtn.disabled = true;
    if (busy && this.insertBtn) this.insertBtn.disabled = true;
  }

  feed(text: string): void {
    if (this.chatting) {
      this.appendToLastAnswer(text);
      return;
    }
    if (this.mode === "write") {
      this.writeText += text;
      if (this.writeSkeleton) {
        this.writeSkeleton.remove();
        this.writeSkeleton = null;
      }
      if (this.writeOut) this.writeOut.textContent = this.writeText;
      this.scheduleReposition();
      return;
    }
    if (this.mode === "translate") {
      this.splitter.push(text);
      if (this.transEl) this.transEl.textContent = this.splitter.translation;
      if (this.explEl && this.explBlock) {
        const explanation = this.splitter.explanation;
        this.explBlock.style.display = explanation ? "" : "none";
        this.explEl.textContent = explanation;
      }
      if (this.body.querySelector(".skeleton")) this.body.replaceChildren();
      if (this.transEl && !this.transEl.isConnected) {
        this.rebuildTranslateBody();
      }
    } else {
      this.polishText += text;
      if (this.newEl) {
        if (this.polishSkeleton) {
          this.polishSkeleton.remove();
          this.polishSkeleton = null;
        }
        this.newEl.textContent = this.polishText;
      }
    }
    this.scheduleReposition();
  }

  private scheduleReposition(): void {
    if (this.positionTimer !== undefined) return;
    this.positionTimer = window.setTimeout(() => {
      this.positionTimer = undefined;
      if (this.rect && this.anchor) this.reposition(this.rect, this.anchor);
    }, 120);
  }

  private rebuildTranslateBody(): void {
    // after the skeleton is removed we re-attach the two blocks
    const transBlock = el("div", "block");
    transBlock.append(el("div", "label", "译文"), this.transEl!);
    this.explBlock = el("div", "block");
    this.explBlock.append(el("div", "label", "解释"), this.explEl!);
    this.explBlock.style.display = this.splitter.explanation ? "" : "none";
    this.body.append(transBlock, this.explBlock);
  }

  finish(finishReason: string | undefined): void {
    this.streaming = false;
    this.finishReason = finishReason;
    if (this.chatting) {
      this.chatting = false;
      this.setBusy(false);
      return;
    }
    this.setBusy(false);
    if (this.mode === "write") {
      if (!this.writeText.trim()) {
        this.showError("empty");
        return;
      }
      if (this.insertBtn) this.insertBtn.disabled = finishReason !== "stop";
      const action = this.writeHasSelection ? "替换" : "插入";
      this.hint.textContent =
        finishReason === "stop" ? `检查一下，再${action}` : `输出被截断，不能${action}`;
      this.scheduleReposition();
      return;
    }
    if (this.mode === "translate") {
      if (!this.splitter.explanation && this.explBlock) this.explBlock.style.display = "none";
      if (!this.splitter.translation && !this.splitter.explanation) {
        this.showError("empty");
      }
    } else if (this.replaceBtn) {
      this.replaceBtn.disabled = finishReason !== "stop" || !this.polishText.trim();
    }
    this.scheduleReposition();
  }

  setTone(tone: Tone | null): void {
    for (const [key, button] of this.toneButtons) {
      button.setAttribute("aria-pressed", String(key === tone));
    }
  }

  setReplaceEnabled(enabled: boolean): void {
    if (this.replaceBtn) this.replaceBtn.disabled = !enabled;
  }

  get currentTone(): Tone | null {
    for (const [tone, button] of this.toneButtons) {
      if (button.getAttribute("aria-pressed") === "true") return tone;
    }
    return null;
  }

  get lastFinishReason(): string | undefined {
    return this.finishReason;
  }

  get resultText(): string {
    return this.mode === "write" ? this.writeText : this.polishText;
  }

  get isStreaming(): boolean {
    return this.streaming;
  }

  addTurn(role: "user" | "assistant", text: string): void {
    const block = el("div", "block");
    block.append(el("div", "label", role === "user" ? "追问" : "回答"));
    const body = el("div", role === "user" ? "expl" : "trans", text);
    block.append(body);
    this.body.append(block);
    this.body.scrollTop = this.body.scrollHeight;
  }

  startChatAnswer(question: string): void {
    this.chatting = true;
    this.addTurn("user", question);
    this.addTurn("assistant", "");
    this.setBusy(true);
  }

  appendToLastAnswer(text: string): void {
    const blocks = this.body.querySelectorAll(".block");
    const last = blocks[blocks.length - 1];
    const textEl = last?.querySelector(".trans");
    if (textEl) {
      textEl.textContent = (textEl.textContent ?? "") + text;
      this.body.scrollTop = this.body.scrollHeight;
    }
  }

  showError(code: string): void {
    this.streaming = false;
    const copy = errorCopy(code);
    if (!copy) {
      this.setBusy(false);
      return;
    }
    const box = el("div", "err");
    box.append(el("b", undefined, copy.title), el("div", undefined, copy.detail));
    if (copy.action) {
      const button = el("button", "btn", copy.action);
      button.type = "button";
      button.style.marginTop = "10px";
      button.addEventListener("click", () => {
        if (copy.action === "去设置") this.handlers.onOpenOptions();
        else this.handlers.onRetry();
      });
      box.append(button);
    }
    this.body.replaceChildren(box);
    this.setBusy(true);
  }

  private submit(): void {
    if (!this.input || this.streaming) return;
    const question = this.input.value.trim();
    if (!question) return;
    this.input.value = "";
    this.handlers.onSubmit(question);
  }

  close(): void {
    this.el.style.display = "none";
    this.body.replaceChildren();
    this.foot.replaceChildren();
    this.streaming = false;
    this.chatting = false;
    this.polishSkeleton = null;
    this.writeText = "";
    this.writeInput = null;
    this.writeOut = null;
    this.writeSkeleton = null;
    this.insertBtn = null;
    this.writeHasSelection = false;
    this.writeTone = null;
  }

  reposition(rect: DOMRect, toolbar: Anchor): void {
    this.rect = rect;
    this.anchor = toolbar;
    const height = this.el.offsetHeight || 320;
    const placement = cardPlacement(
      rect,
      toolbar,
      { w: 404, h: height },
      window.innerWidth,
      window.innerHeight,
    );
    // Always anchor by top: a card placed "above" the toolbar must not be
    // pushed off-screen when streamed text makes it taller.
    const top = Math.max(8, Math.min(placement.y, window.innerHeight - height - 8));
    this.el.style.top = `${top}px`;
    this.el.style.bottom = "";
    this.el.style.left = `${placement.x}px`;
  }
}
