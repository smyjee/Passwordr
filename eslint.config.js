import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";

export default tseslint.config(
  { ignores: ["dist", "coverage", "node_modules"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    plugins: { "react-hooks": reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  {
    // Security paths: generators, strength engine and HIBP must never use Math.random.
    files: ["client/src/generator/**/*.ts", "client/src/strength/**/*.ts", "client/src/lib/hibp.ts"],
    ignores: ["**/*.test.ts"],
    rules: {
      "no-restricted-properties": [
        "error",
        { object: "Math", property: "random", message: "Use the CSPRNG in generator/rng.ts." },
      ],
      "no-console": "error",
    },
  },
  {
    // Vendored shadcn/ui components: keep upstream code as-is.
    files: ["client/src/components/ui/**/*.tsx", "client/src/hooks/**/*.ts*"],
    rules: { "react-hooks/purity": "off", "react-hooks/set-state-in-effect": "off", "@typescript-eslint/no-empty-object-type": "off", "@typescript-eslint/no-unused-vars": "off" },
  },
);
