# Explainer Library

A static site that lists every HTML file in `explainers/` and every video in `videos/`, with search, Open, Download and a built-in video player.

It runs in two ways:

| | GitHub Pages (hosted) | Your computer (`node scripts/serve.mjs`) |
|---|---|---|
| Who can open it | Anyone with the link | You, or your network with `--host 0.0.0.0` |
| Add files | Upload on GitHub (footer links) | **+ Add files** button, or drag files onto the page |
| Edit title / description / tags | **Manage → Edit details** prepares the change; you paste it on GitHub and commit | **Edit details → Save**, done |
| Delete | **Manage → Delete** opens GitHub's delete page; you commit there | **Delete**, done |
| Who can change things | Only people with write access to the repo | Only the computer running the server (unless `--allow-remote-edits`) |

GitHub Pages only serves files and can't save anything, so on the hosted site every change goes through GitHub. You sign in there, and GitHub checks you have write access to the repo. Visitors don't see the Manage buttons unless they click **Manage** in the footer, and even then GitHub won't let them commit anything.

## Run it on your computer (Linux, macOS or Windows)

Needs Node.js 18 or newer (`node --version`). On Ubuntu/Debian: `sudo apt install nodejs`. On RHEL/Fedora: `sudo dnf install nodejs`.

```
git clone https://github.com/omnamasivayam/Learning.git
cd Learning
node scripts/serve.mjs
```

Open http://localhost:8000. Stop it with Ctrl+C.

- `--port 9000` uses another port.
- `--host 0.0.0.0` lets colleagues open `http://<your-ip>:8000`. They can browse but get no edit buttons.
- `--allow-remote-edits` (together with `--host 0.0.0.0`) lets them add, edit and delete too. Use it only on a network you trust.

Changes save into this folder: files go to `explainers/` and `videos/`, and edited text goes to `library.json`. To put them on the hosted site too, commit and push:

```
git add -A
git commit -m "Update library"
git push
```

To get changes made on GitHub, run `git pull`.

`python3 -m http.server` still works for browsing (run `node scripts/build-catalog.mjs` first), but it can't save, so the page hides the edit buttons.

## Add a new explainer on GitHub (no code)

1. On the site, click **Add an explainer** in the footer, or open the `explainers` folder on GitHub and click **Add file → Upload files**.
2. Drag in the `.html` file. Prefer a short lowercase name like `postgres-internals.html`.
3. Click **Commit changes**. The workflow rebuilds the catalog and the site updates in about a minute.

The card's title comes from the file's `<title>`, its text from `<meta name="description">` (or `claude:search`), and optional tags from `<meta name="keywords" content="Databases, Distributed">`. Anything you set with **Edit details** (saved in `library.json`) takes priority.

## Add a video

1. Upload the `.mp4` (or `.webm`) into the `videos` folder ("Add a video" in the footer, or **+ Add files** locally).
2. Give it the same name as its explainer (`videos/postgres-internals.mp4` next to `explainers/postgres-internals.html`). The two are then linked: the explainer's card gets a **▶ Video** button, and the video borrows the explainer's title and description.
3. A video with no matching explainer is titled from its file name. Use **Edit details** to change it.

Videos play in a built-in player, and `…/#watch=videos/<name>.mp4` links straight to one. GitHub's web upload takes files up to 25 MB. Larger files (up to 100 MB) need `git push`.

## Edit text on the hosted site, step by step

1. Click **Manage** in the footer, then **Edit details** on a card.
2. Change the text and click **Prepare change for GitHub**. The new `library.json` is copied to your clipboard.
3. Click **Open library.json on GitHub**, select all, paste, and click **Commit changes**.

## One-time setup

Repo **Settings → Pages → Build and deployment → Source: GitHub Actions**.
