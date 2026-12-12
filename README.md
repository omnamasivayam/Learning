# Explainer Library

A static GitHub Pages site that lists every HTML file in `explainers/`, with search, Open and Download buttons.

## Add a new explainer (no code)

1. On GitHub, open the repo, go into the `explainers` folder, click **Add file → Upload files** (or use the "Add an explainer" link in the site footer).
2. Drag in the `.html` file. Prefer a short lowercase name like `postgres-internals.html`.
3. Click **Commit changes**. The workflow rebuilds the catalog and the site updates in about a minute.

The card's title comes from the file's `<title>`, the text from `<meta name="description">` (or `claude:search`), and optional tags from `<meta name="keywords" content="Databases, Distributed">`.

To remove one, delete the file on GitHub the same way.

## One-time setup

Repo **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## Preview locally

```
node scripts/build-catalog.mjs
python -m http.server 8000
```

Then open http://localhost:8000.
