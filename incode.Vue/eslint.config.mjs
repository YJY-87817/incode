import js from "@eslint/js";
import pluginVue from "eslint-plugin-vue";
import skipFormatting from "@vue/eslint-config-prettier/skip-formatting";
import tseslint from "typescript-eslint";
import globals from "globals";

// ESLint 9 flat config：eslint:recommended + vue/flat/essential；.ts 另外套用 typescript-eslint recommended。
// TypeScript 逐步導入中：.vue 的 <script> 可以是 JS 或 lang="ts"（以 TS parser 解析，型別由 vue-tsc 檢查）
export default tseslint.config(
  {
    ignores: ["dist/**", "coverage/**", "node_modules/**"],
  },
  js.configs.recommended,
  pluginVue.configs["flat/essential"],
  {
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: { ...globals.browser },
    },
    rules: {
      "vue/multi-word-component-names": "off",
      // ESLint 9 起 catch 的參數也算未使用（caughtErrors 預設改為 all），維持原本 ESLint 8 的行為
      "no-unused-vars": ["error", { caughtErrors: "none" }],
    },
  },
  {
    files: ["**/*.vue"],
    languageOptions: {
      parserOptions: { parser: { ts: tseslint.parser } },
    },
  },
  {
    files: ["**/*.ts"],
    extends: [tseslint.configs.recommended],
    rules: {
      // TS 檔以 @typescript-eslint/no-unused-vars 檢查（理解型別用法）
      "no-unused-vars": "off",
      "@typescript-eslint/no-unused-vars": ["error", { caughtErrors: "none" }],
    },
  },
  {
    // 設定檔與測試在 Node 執行
    files: ["*.config.js", "*.config.mjs", "**/*.test.js", "**/*.test.ts"],
    languageOptions: { globals: { ...globals.node } },
  },
  // 格式交給 Prettier（npm run format），ESLint 只關閉與 Prettier 衝突的規則；放在最後
  skipFormatting,
);
