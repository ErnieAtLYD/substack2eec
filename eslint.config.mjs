import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Scratch files written by the remember plugin. Gitignored, so they exist
    // locally but never in CI — without this, `npm run lint` reports a
    // different warning count on a laptop than on a runner, and
    // --max-warnings=0 would fail locally only.
    ".remember/**",
  ]),
  {
    rules: {
      // `const { bodyText, bodyHtml, ...meta } = post` is the idiomatic way to
      // omit fields before they cross a wire. The omitted bindings are unused
      // *by design*, so flagging them pushed call sites into `_bt`/`_bh`
      // naming that obscured which fields were being dropped. Allow the
      // pattern here instead of working around it at each site; a leading
      // underscore still marks a genuinely-unused binding elsewhere.
      "@typescript-eslint/no-unused-vars": ["warn", {
        ignoreRestSiblings: true,
        argsIgnorePattern: "^_",
        varsIgnorePattern: "^_",
        caughtErrorsIgnorePattern: "^_",
      }],
    },
  },
]);

export default eslintConfig;
