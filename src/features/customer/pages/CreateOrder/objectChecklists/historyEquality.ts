export function canonical(value: unknown): string {
  return (
    JSON.stringify(value, (_, v) => {
      if (!v || typeof v !== 'object' || Array.isArray(v)) return v
      return Object.fromEntries(
        Object.entries(v)
          .filter(([, field]) => field != null)
          .sort(([a], [b]) => a.localeCompare(b)),
      )
    }) ?? ''
  )
}
export function isEqual(a: unknown, b: unknown) {
  return canonical(a) === canonical(b)
}
