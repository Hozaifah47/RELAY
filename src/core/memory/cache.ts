// Retain recently used entries within a count and optional payload budget.
// Authorization and revision checks still belong to the caller.
export class ReadCache<T> {
  private entries = new Map<string, { value: T; bytes: number }>();
  private used = 0;
  constructor(
    private capacity: number,
    private maxBytes = Infinity,
  ) {}
  get size() {
    return this.entries.size;
  }
  clear() {
    this.entries.clear();
    this.used = 0;
  }
  get(key: string) {
    const entry = this.entries.get(key);
    if (!entry) return;
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.value;
  }
  set(key: string, value: T) {
    const bytes = Number.isFinite(this.maxBytes)
      ? Buffer.byteLength(JSON.stringify(value))
      : 0;
    const old = this.entries.get(key);
    if (old) {
      this.used -= old.bytes;
      this.entries.delete(key);
    }
    if (bytes > this.maxBytes) return;
    for (const [id, entry] of this.entries) {
      if (
        this.entries.size < this.capacity &&
        this.used + bytes <= this.maxBytes
      )
        break;
      this.entries.delete(id);
      this.used -= entry.bytes;
    }
    this.entries.set(key, { value, bytes });
    this.used += bytes;
  }
}
