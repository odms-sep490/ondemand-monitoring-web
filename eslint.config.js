import eslint from '@eslint/js'
import prettier from 'eslint-config-prettier'
import tseslint from 'typescript-eslint'

const readonly = (...names) => Object.fromEntries(names.map((name) => [name, 'readonly']))

export default tseslint.config(
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  prettier,
  { ignores: ['dist', 'coverage', '.agents', 'evd'] },
  {
    // `_name` marks a parameter kept only to match a caller-facing signature.
    files: ['**/*.{ts,tsx}'],
    rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }] },
  },
  {
    // Node scripts.
    files: ['ai-training/**/*.mjs', 'scripts/**/*.mjs', 'e2e/**/*.mjs'],
    languageOptions: {
      globals: readonly('Buffer', 'URL', 'console', 'fetch', 'process', 'setTimeout', 'structuredClone'),
    },
  },
  {
    // Playwright scripts also run callbacks inside the browser page.
    files: ['e2e/**/*.mjs'],
    languageOptions: { globals: readonly('document', 'navigator', 'window') },
  },
  {
    files: ['public/mimi-pcm-worklet.js'],
    languageOptions: {
      globals: readonly('AudioWorkletProcessor', 'registerProcessor', 'sampleRate'),
    },
  },
)
