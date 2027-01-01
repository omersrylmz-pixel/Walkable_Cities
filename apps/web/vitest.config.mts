import { fileURLToPath } from 'node:url';
import path from 'node:path';
import ts from 'typescript';

import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [{
    name: 'test-tsx-transpile',
    enforce: 'pre',
    transform(code, id) {
      const cleanId = id.split('?')[0].replaceAll('\\', '/');
      const srcRoot = fileURLToPath(new URL('./src/', import.meta.url)).replaceAll('\\', '/');
      if (!cleanId.startsWith(srcRoot) || !cleanId.endsWith('.tsx') || cleanId.includes('/node_modules/')) return undefined;
      const output = ts.transpileModule(code, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, sourceMap: true }, fileName: path.basename(cleanId) });
      return { code: output.outputText, map: output.sourceMapText ? JSON.parse(output.sourceMapText) : null };
    },
  }],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
