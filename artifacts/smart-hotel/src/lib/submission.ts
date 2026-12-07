export function newKey(): string {
  return crypto.randomUUID();
}

/** Keep the key when a response is lost; only a confirmed success clears it. */
export function submissionKey(scope: string, payload: unknown): string {
  const storageKey = `hotel-submission:${scope}`;
  const fingerprint = JSON.stringify(payload);
  const saved = sessionStorage.getItem(storageKey);
  if (saved) {
    try {
      const value = JSON.parse(saved) as { fingerprint: string; key: string };
      if (value.fingerprint === fingerprint && typeof value.key === "string" && value.key.length >= 16 && value.key.length <= 80) return value.key;
    } catch { /* Replace malformed local draft metadata, not server-owned orders. */ }
  }
  const key = newKey();
  sessionStorage.setItem(storageKey, JSON.stringify({ fingerprint, key }));
  return key;
}

export function finishSubmission(scope: string) {
  sessionStorage.removeItem(`hotel-submission:${scope}`);
}
