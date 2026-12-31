export class Cache {
  constructor(capacity = 4, policy = "LRU") {
    if (
      !Number.isInteger(capacity) ||
      capacity < 1 ||
      capacity > 100 ||
      !["LFU", "LRU", "FIFO"].includes(policy)
    )
      throw Error("Choose a capacity of 1–100 and LRU, LFU or FIFO");
    this.capacity = capacity;
    this.policy = policy;
    this.map = new Map();
    this.hits = 0;
    this.misses = 0;
    this.evictions = 0;
  }
  purge(now = Date.now()) {
    for (const [k, v] of this.map)
      if (v.until && v.until <= now) this.map.delete(k);
  }
  get(k, now = Date.now()) {
    this.purge(now);
    const v = this.map.get(k);
    if (!v) {
      this.misses++;
      return null;
    }
    this.hits++;
    v.freq++;
    if (this.policy === "FIFO") return v.value;
    this.map.delete(k);
    this.map.set(k, v);
    return v.value;
  }
  set(k, value, ttl = 0, now = Date.now()) {
    if (!k || !Number.isSafeInteger(ttl) || ttl < 0 || ttl > 86400)
      throw Error("Invalid key or TTL (0–86400 seconds)");
    this.purge(now);
    this.map.delete(k);
    let victim;
    if (this.map.size >= this.capacity) {
      victim = this.map.keys().next().value;
      if (this.policy === "LFU")
        for (const [id, v] of this.map)
          if (v.freq < this.map.get(victim).freq) victim = id;
      this.map.delete(victim);
      this.evictions++;
    }
    this.map.set(k, { value, until: ttl ? now + ttl * 1000 : 0, freq: 1 });
    return victim ? "Evicted " + victim : "OK";
  }
  run(line) {
    const [op, k, v, t, extra] = line.trim().split(/\s+/);
    if (op.toUpperCase() === "SET" && v !== undefined && !extra)
      return this.set(k, v, Number(t || 0));
    if (k && !v) {
      if (op.toUpperCase() === "GET") return this.get(k) ?? "(miss)";
      if (op.toUpperCase() === "DEL") {
        this.purge();
        return this.map.delete(k) ? "Deleted" : "Missing";
      }
    }
    throw Error("Use SET key value [seconds], GET key or DEL key");
  }
}
export function replay(keys, size, policy) {
  const c = new Cache(size, policy);
  for (const k of keys) if (c.get(k) === null) c.set(k, k);
  return c;
}
// Execute on a private copy, publishing it only if every command succeeded.
export function atomicBatch(db, lines) {
  const next = Object.assign(new Cache(db.capacity, db.policy), db, {
    map: structuredClone(db.map),
  });
  const results = lines.map((line) => next.run(line));
  Object.assign(db, next);
  return results;
}
