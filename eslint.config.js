// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettier = require('eslint-config-prettier');

const HEX = '^#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$';
const HEX_IN_TEXT = '#([0-9a-fA-F]{6}|[0-9a-fA-F]{8})\\b';

module.exports = defineConfig([
  expoConfig,
  prettier,
  {
    ignores: ['node_modules/*', 'design/*', 'android/*', 'ios/*', 'src/db/migrations/*', '.expo/*'],
  },
  {
    // Colours come only from src/theme (tokens, chart palettes, fixed pattern art).
    files: ['app/**/*.{ts,tsx}', 'src/components/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: `Literal[value=/${HEX}/]`,
          message: 'No hard-coded colours. Use useTheme() tokens or src/theme/fixed.ts.',
        },
        {
          selector: `TemplateElement[value.raw=/${HEX_IN_TEXT}/]`,
          message: 'No hard-coded colours. Use useTheme() tokens or src/theme/fixed.ts.',
        },
        {
          selector: 'Literal[value=/^rgba?\\(/]',
          message: 'No hard-coded colours. Use useTheme() tokens or src/theme/fixed.ts.',
        },
      ],
    },
  },
  {
    // No network, ever (CLAUDE.md hard rule).
    files: ['app/**/*.{ts,tsx}', 'src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-globals': [
        'error',
        { name: 'fetch', message: 'Thuttu Flow never uses the network.' },
        { name: 'XMLHttpRequest', message: 'Thuttu Flow never uses the network.' },
        { name: 'WebSocket', message: 'Thuttu Flow never uses the network.' },
      ],
      'no-restricted-imports': [
        'error',
        { name: 'axios', message: 'Thuttu Flow never uses the network.' },
      ],
    },
  },
]);
