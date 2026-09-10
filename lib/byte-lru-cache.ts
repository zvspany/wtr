// Byte and entry budgets also cover empty/negative cache entries.
export class ByteLruCache<T> {
  private readonly entries = new Map<string, { value: T; bytes: number }>();
  private bytes = 0;
  constructor(
    private readonly maximumBytes: number,
    private readonly measure: (value: T) => number,
    private readonly maximumEntries = 4096,
  ) {}
  has(key: string) {
    return this.entries.has(key);
  }
  get(key: string) {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.value;
  }
  delete(key: string) {
    const previous = this.entries.get(key);
    if (previous) this.bytes -= previous.bytes;
    this.entries.delete(key);
  }
  set(key: string, value: T) {
    this.delete(key);
    const bytes = this.measure(value) + key.length * 2 + 64;
    if (!Number.isFinite(bytes) || bytes < 0 || bytes > this.maximumBytes) return;
    this.entries.set(key, { value, bytes });
    this.bytes += bytes;
    while (this.bytes > this.maximumBytes || this.entries.size > this.maximumEntries)
      this.delete(this.entries.keys().next().value!);
  }
}
