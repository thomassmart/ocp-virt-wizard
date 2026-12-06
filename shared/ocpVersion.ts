/** Default target for new plans. OpenShift 5.0 is the current GA release. */
export const DEFAULT_OCP_VERSION = '5.0';

/** Compare OpenShift versions like "5.0" / "4.22" (major, then minor). */
export function ocpVersionAtLeast(version: string, minimum: string): boolean {
  const parse = (v: string): [number, number] => {
    const parts = String(v)
      .trim()
      .split('.')
      .map((p) => Number.parseInt(p, 10));
    const major = Number.isFinite(parts[0]) ? parts[0]! : 0;
    const minor = Number.isFinite(parts[1]) ? parts[1]! : 0;
    return [major, minor];
  };
  const [aMaj, aMin] = parse(version);
  const [bMaj, bMin] = parse(minimum);
  if (aMaj !== bMaj) return aMaj > bMaj;
  return aMin >= bMin;
}
