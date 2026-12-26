// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

// Findings older than the linter are listed in eslint-suppressions.json; new ones fail.
// After fixing one: npx eslint . --prune-suppressions
module.exports = defineConfig([
  expoConfig,
  {
    rules: {
      'react/no-unescaped-entities': 'off', // about HTML; quotes are fine in <Text>
      'react-hooks/exhaustive-deps': 'error', // only errors can be listed as old findings
    },
  },
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: { '@typescript-eslint/no-unused-vars': 'error' },
  },
  {
    files: ['__tests__/**'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  { ignores: ['dist/*', '.expo/*', 'android/*', 'ios/*'] },
]);
