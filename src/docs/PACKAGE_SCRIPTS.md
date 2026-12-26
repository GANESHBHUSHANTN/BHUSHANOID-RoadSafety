# Recommended package scripts

The supplied `package.json` defines `dev`, `build`, `start`, `preview`, `clean`, and `lint`. It does not currently define `test` or `typecheck`.

After verifying the command locally, add the following entries to the existing `scripts` object (do not replace the whole package.json):

```json
{
  "test": "tsx --test src/utils/riskEngine.test.ts",
  "typecheck": "tsc --noEmit",
  "check": "npm run typecheck && npm run test && npm run build"
}
```

Then use:

```bash
npm run check
```

Do not report CI checks as passing until they have actually run successfully in your environment.
