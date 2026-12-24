# La Muerte — clean v40

This is a cleaned copy of the v40 website build.

## Structure
- HTML pages and redirects remain in the repository root.
- `assets/css/` contains stylesheets.
- `assets/js/` contains browser scripts.
- `assets/images/` and `images/` retain the image assets used by the build.
- `database/sql/` contains SQL scripts; these are source files and are not run by uploading the site.
- `sw.js` stays in the repository root because pages register the service worker at `/sw.js`.
- `manifest.json` stays in the repository root for the PWA.

## Deployment
Upload the contents of this folder to the GitHub Pages repository root, preserving folders.
Do not upload this folder as an extra nested directory.
