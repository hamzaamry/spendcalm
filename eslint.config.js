// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    rules: {
      'react/no-unescaped-entities': 'off', // about HTML; quotes are fine in <Text>
      'react-hooks/exhaustive-deps': 'error',
      'one-var': ['error', 'never'], // one declaration per line reads top to bottom
    },
  },
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: { '@typescript-eslint/no-unused-vars': 'error' },
  },
  {
    files: ['__tests__/**', 'test-utils/**'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  { ignores: ['dist/*', '.expo/*', 'android/*', 'ios/*'] },
]);
