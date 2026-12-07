export function matchesTextSearch(query: string, fields: (string | null | undefined)[]): boolean {
  const normalize = (value: string) => value.normalize("NFKC").toLocaleLowerCase("ko-KR");
  const needle = normalize(query.trim());
  return !needle || fields.some(value => value != null && normalize(value).includes(needle));
}
