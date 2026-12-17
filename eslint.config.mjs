import ts from "typescript-eslint";
export default [
  { ignores: ["tests/fixtures/**/*.cjs"] },
  ...ts.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_" },
      ],
    },
  },
];
