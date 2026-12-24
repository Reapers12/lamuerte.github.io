# La Muerte — organized project

## Structure
- Root: HTML pages, `sw.js`, `manifest.json`, and runtime/edge-function source files that are intentionally kept at root.
- `assets/css/`: stylesheets.
- `assets/js/`: browser JavaScript.
- `assets/images/`: image assets.
- `database/sql/`: SQL migrations and setup scripts.

## Important
HTML pages remain in the repository root to preserve existing page URLs.
`sw.js` and `manifest.json` remain in the root to preserve the PWA/service-worker scope.
Deploy the entire folder contents to the repository root, preserving this folder structure.
