import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';
import js from '@eslint/js';
import ts from 'typescript-eslint';
import { defineConfig } from 'eslint/config';

export default defineConfig([
  { ignores: ['dist/**', 'node_modules/**'] },
  { files: ['**/*.{ts,tsx}'], extends: [js.configs.recommended, ts.configs.recommended] },
  firebaseRulesPlugin.configs['flat/recommended'],
]);
