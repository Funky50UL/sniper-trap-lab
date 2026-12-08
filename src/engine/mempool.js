export class VirtualMempool {
  constructor() { this.queue = []; this.sequence = 0; }

  submit(tx) {
    if (!tx || typeof tx !== "object") throw new TypeError("Transaction required");
    const item = { ...tx, priority: Number(tx.priority ?? 0), arrival: Number(tx.arrival ?? 0), sequence: this.sequence++ };
    this.queue.push(item);
    return item.sequence;
  }

  drain(limit = Infinity) {
    if (!(limit >= 0)) throw new RangeError("limit must be non-negative");
    this.queue.sort((a, b) => b.priority - a.priority || a.arrival - b.arrival || a.sequence - b.sequence);
    return this.queue.splice(0, limit);
  }

  get size() { return this.queue.length; }
}
