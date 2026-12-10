/**
 * Persistence interface (future):
 *   async get(id)
 *   async set(id, value)
 *   async delete(id)
 *   async has(id)
 *   async all()
 *   async recentReflections(prefix) {
    return [...this.map.entries()].filter(([key]) => key.startsWith(prefix))
      .map(([, r]) => ({ id: r.id, title: r.originalRealityId, createdAt: r.createdAt }))
      .sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id)).slice(0, 50);
  }
  async close()
 * 
 * This is a stub implementation using a local Map. 
 * Replace with Postgres/other backend by following the same shape.
 */
export class InMemoryStore {
  constructor() {
    this.map = new Map();
  }
  async get(id) { return this.map.get(id); }
  async set(id, value) { this.map.set(id, value); }
  async delete(id) { this.map.delete(id); }
  async has(id) { return this.map.has(id); }
  async all() { return Array.from(this.map.values()); }
  async recentReflections(prefix) {
    return [...this.map.entries()].filter(([key]) => key.startsWith(prefix))
      .map(([, r]) => ({ id: r.id, title: r.originalRealityId, createdAt: r.createdAt }))
      .sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id)).slice(0, 50);
  }
  async close() {} // no-op for in-memory

  async update(id, updaterFn) {
    const prev = this.map.get(id);
    const next = updaterFn(prev);
    this.map.set(id, next);
    return next;
  }

  async pushToList(key, item) {
    const arr = this.map.get(key) || [];
    arr.push(item);
    this.map.set(key, arr);
    return arr;
  }

  async list(key) {
    return this.map.get(key) || [];
  }
}