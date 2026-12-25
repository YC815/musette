const running = new Map<string, Promise<unknown>>();

/** 同一把鍵同時只跑一次，連點兩下不會付兩次錢。 */
export function once<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = running.get(key);
  if (existing) return existing as Promise<T>;
  const p = fn().finally(() => running.delete(key));
  running.set(key, p);
  return p;
}
