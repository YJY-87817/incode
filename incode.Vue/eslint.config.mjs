import js from "@eslint/js";
import pluginVue from "eslint-plugin-vue";
import skipFormatting from "@vue/eslint-config-prettier/skip-formatting";
import globals from "globals";

// ESLint 9 flat config（取代原本的 .eslintrc.cjs，規則相同：vue3-essential + eslint:recommended + prettier）
export default [
  {
    ignores: ["dist/**", "coverage/**", "node_modules/**"],
  },
  js.configs.recommended,
  ...pluginVue.configs["flat/essential"],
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
    // 設定檔與建置腳本在 Node 執行
    files: ["*.config.js", "*.config.mjs"],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    files: ["**/*.test.js"],
    languageOptions: { globals: { ...globals.node } },
  },
  // 格式交給 Prettier（npm run format），ESLint 只關閉與 Prettier 衝突的規則；放在最後
  skipFormatting,
];
