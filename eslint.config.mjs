import { defineConfig, globalIgnores } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  // Reused UI code, written before these rules were on. Kept as it is; new
  // code elsewhere follows them.
  {
    files: [
      'src/components/**',
      'src/helpers/**',
      'src/hooks/use-form-field.ts',
      'src/hooks/use-safe-form-context.ts',
      'src/types/**',
    ],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      'react-hooks/refs': 'off',
      'react-hooks/set-state-in-effect': 'off',
    },
  },
  // The session tests mock React Query and call its hooks as plain functions.
  {
    files: ['tests/unit/auth/**'],
    rules: { 'react-hooks/rules-of-hooks': 'off' },
  },
  globalIgnores([
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    'drizzle/**',
    'playwright-report/**',
    'test-results/**',
  ]),
])

export default eslintConfig
