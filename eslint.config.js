// Code checker (tidy-up step 8, Dec 2): `npm run lint`, also run by CI's check job.
// Errors fail CI. Warnings are known patterns left for later, each needs care because a "fix" can change behaviour:
// - react-hooks/exhaustive-deps: some effects leave a value out on purpose (e.g. Discover's EDHREC loader).
// - the React Compiler rules from eslint-plugin-react-hooks 7 (set-state-in-effect, refs, immutability, purity,
//   use-memo, preserve-manual-memoization): advice for the compiler, which the app doesn't use yet.
// - no-explicit-any: raw Scryfall / EDHREC answers, to be typed when those files are next touched.
import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

const later = 'warn';

export default tseslint.config(
  { ignores: ['dist', 'dev-dist', 'legacy', 'reference', 'node_modules', 'public', 'test-results', 'playwright-report'] },
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': later,
      'react-hooks/set-state-in-effect': later,
      'react-hooks/refs': later,
      'react-hooks/immutability': later,
      'react-hooks/purity': later,
      'react-hooks/use-memo': later,
      'react-hooks/preserve-manual-memoization': later,
      '@typescript-eslint/no-explicit-any': later,
      'no-empty': ['error', { allowEmptyCatch: true }], // `try { localStorage… } catch {}`: storage can be blocked
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true }],
      // the code's own style: `ok && go()`, `a ? b() : c()`
      '@typescript-eslint/no-unused-expressions': ['error', { allowShortCircuit: true, allowTernary: true }],
    },
  },
);
