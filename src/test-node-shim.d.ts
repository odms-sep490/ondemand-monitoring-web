// Node pieces used by the dataset-driven Vitest suites (the app itself never imports them).
declare module 'node:fs' {
  const fs: {
    existsSync(path: string): boolean
    readFileSync(path: string, encoding: 'utf-8' | 'utf8'): string
    writeFileSync(path: string, data: string, encoding?: 'utf-8' | 'utf8'): void
    mkdirSync(path: string, options?: { recursive?: boolean }): void
  }
  export default fs
}
declare module 'node:path' {
  const path: {
    resolve(...parts: string[]): string
    join(...parts: string[]): string
    dirname(path: string): string
  }
  export default path
}
declare const __dirname: string
declare const process: { cwd(): string; env: Record<string, string | undefined> }
