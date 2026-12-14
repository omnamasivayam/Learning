# Explainer Library

A static GitHub Pages site that lists every HTML file in `explainers/`, with search, Open and Download buttons.

## Add a new explainer (no code)

1. On GitHub, open the repo, go into the `explainers` folder, click **Add file → Upload files** (or use the "Add an explainer" link in the site footer).
2. Drag in the `.html` file. Prefer a short lowercase name like `postgres-internals.html`.
3. Click **Commit changes**. The workflow rebuilds the catalog and the site updates in about a minute.

The card's title comes from the file's `<title>`, the text from `<meta name="description">` (or `claude:search`), and optional tags from `<meta name="keywords" content="Databases, Distributed">`.

To remove one, delete the file on GitHub the same way.

## Add a video

1. Upload the `.mp4` (or `.webm`) into the `videos` folder the same way ("Add a video" in the site footer).
2. Give it the same name as its explainer (`videos/postgres-internals.mp4` next to `explainers/postgres-internals.html`). The two are then linked: the explainer's card gets a **▶ Video** button, and the video borrows the explainer's title and description.
3. A video with no matching explainer is titled from its file name. To set its text, add `videos/<same-name>.json` containing `{"title": "...", "description": "...", "tags": ["..."]}`.

Videos play in a built-in player on the site, and `…/#watch=videos/<name>.mp4` links straight to one. GitHub's web upload takes files up to 25 MB; larger files (up to 100 MB) need `git push`.

## One-time setup

Repo **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## Preview locally

```
node scripts/build-catalog.mjs
python -m http.server 8000
```

Then open http://localhost:8000.
