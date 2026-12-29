import type { CommandCompletionCandidate, CommandCompletions } from './CommandCompletion';

export class CommandCompletionSession {
  private readonly input: HTMLInputElement;
  private readonly originalValue: string;
  private readonly originalSelectionStart: number;
  private readonly originalSelectionEnd: number;
  private readonly start: number;
  private readonly end: number;
  private readonly prefix: string;
  private readonly suffix: string;
  private candidates: CommandCompletionCandidate[];
  private insertedIndex: number | null = null;
  private nextIndex = 0;
  private footer = false;

  constructor(input: HTMLInputElement, completions: CommandCompletions) {
    this.input = input;
    this.originalValue = input.value;
    this.originalSelectionStart = input.selectionStart ?? input.value.length;
    this.originalSelectionEnd = input.selectionEnd ?? this.originalSelectionStart;
    this.start = completions.start;
    this.end = completions.end;
    this.prefix = input.value.slice(0, this.start);
    this.suffix = input.value.slice(this.end);
    this.candidates = [...completions.candidates];
  }

  get completions(): CommandCompletions {
    const candidates = [
      ...this.candidates.slice(this.nextIndex),
      ...this.candidates.slice(0, this.nextIndex),
    ];
    return { start: this.start, end: this.end, candidates, footer: this.footer };
  }

  get selection(): number {
    return this.insertedIndex ?? 0;
  }

  get size(): number {
    return this.candidates.length;
  }

  isCurrent(): boolean {
    if (this.insertedIndex === null) {
      return (
        this.input.value === this.originalValue &&
        (this.input.selectionStart ?? this.input.value.length) === this.originalSelectionStart &&
        (this.input.selectionEnd ?? this.originalSelectionEnd) === this.originalSelectionEnd
      );
    }
    const candidate = this.candidates[this.insertedIndex];
    if (!candidate) return false;
    const caret = this.prefix.length + candidate.text.length;
    return (
      this.input.value === `${this.prefix}${candidate.text}${this.suffix}` &&
      (this.input.selectionStart ?? this.input.value.length) === caret &&
      (this.input.selectionEnd ?? caret) === caret
    );
  }

  retain(predicate: (candidate: CommandCompletionCandidate) => boolean): boolean {
    if (!this.candidates.length) return false;
    const current = this.insertedIndex === null ? null : this.candidates[this.insertedIndex];
    const next = this.candidates[this.nextIndex];
    const retained = this.candidates.filter(predicate);
    if (!retained.length || (current && !retained.includes(current))) return false;
    this.candidates = retained;
    if (current) this.insertedIndex = retained.indexOf(current);
    this.nextIndex = Math.max(0, retained.indexOf(next));
    if (retained.length < 2) this.footer = false;
    return true;
  }

  cycle(reverse = false): boolean {
    if (!this.candidates.length) return false;
    const length = this.candidates.length;
    const index = reverse
      ? (this.nextIndex + length - 1) % length
      : (this.nextIndex + Number(this.footer)) % length;
    const returning = this.footer && !reverse;
    this.insert(index);
    this.footer = reverse && length > 1;
    this.nextIndex = reverse || returning ? index : (index + 1) % length;
    return true;
  }

  apply(index: number): boolean {
    if (!this.candidates[index]) return false;
    const actual = (this.nextIndex + index) % this.candidates.length;
    this.insert(actual);
    this.nextIndex = (actual + 1) % this.candidates.length;
    this.footer = false;
    return true;
  }

  private insert(index: number): void {
    const candidate = this.candidates[index];
    this.insertedIndex = index;
    this.input.value = `${this.prefix}${candidate.text}${this.suffix}`;
    const caret = this.prefix.length + candidate.text.length;
    this.input.setSelectionRange(caret, caret);
  }

  restore(): void {
    this.input.value = this.originalValue;
    this.input.setSelectionRange(this.originalSelectionStart, this.originalSelectionEnd);
  }
}
