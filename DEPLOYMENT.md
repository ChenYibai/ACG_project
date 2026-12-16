# Running and deploying Surface Shift

## Local development

Requires Node.js 20 or later.

```sh
npm install
npm run dev
```

Open the local URL Vite prints (normally <http://localhost:5173>). Click
**Begin Level**; the browser will lock the pointer. Use **WASD / arrows** to
move, the **mouse** to look, **Space** to jump and **Esc** to pause. If the
browser refuses pointer lock, click-drag still rotates the camera.

## Production build and preview

```sh
npm ci
npm test
npm run build
npm run preview
```

`vite.config.js` uses a relative `base: './'`, so the generated `dist/` folder
also works when served from a sub-path. The production build has been tested
with a clean browser: the HDR map, skinned character, local fonts and all UI
assets load from `dist/`, and the game starts without console exceptions.

## GitHub Pages

The repository includes `.github/workflows/deploy.yml`, which installs, runs
the unit/route suite, builds and uploads `dist/` to GitHub Pages on every push
to `main`.

1. Push the repository to GitHub.
2. In **Settings → Pages → Build and deployment**, set **Source** to
   **GitHub Actions**.
3. Push to `main` (or run the workflow manually).

The site URL is normally `https://<owner>.github.io/ACG_project/`.

> GitHub Pages on a **private** repository requires a GitHub plan that offers
> Pages for private repositories (for example GitHub Pro). The project
> repository is currently private, so either use a plan that supports it, make
> the repository public, or use one of the deploy options below.

## Netlify

Option A — drag and drop:

1. Run `npm run build`.
2. Open <https://app.netlify.com/drop>.
3. Drag the generated `dist/` folder into the page.

Option B — connect the repository. The included `netlify.toml` already sets
`npm run build` and the publish directory to `dist`. Create a new Netlify site
from the repository and deploy.

## Vercel

Import the repository, keep the detected Vite settings, set:

- Build command: `npm run build`
- Output directory: `dist`

`vite.config.js` uses relative asset URLs, so the same build works on a
preview domain or a custom domain.

## Verification checklist for a public deployment

- Page reaches the **Surface Shift** start screen with the level name, HUD
  preview and both level/settings buttons.
- HDR lighting (or the fallback if it fails) is visible and the settings
  toggle works.
- The skinned character is visible, `Idle → Walking → Jump` animations play,
  and **Show skeleton** exposes the rig.
- Footsteps, jump and landing sounds fire after the first click.
- Level select shows one unlocked level at first; winning a level unlocks the
  next; reloading the page keeps progress and settings.
- **Clear progress** requires two clicks and returns to level 1.
- No local 404s: check the browser network panel for `env/`, `models/`,
  `assets/` and font requests.

## Current publication status

The production bundle and both deploy paths are ready. No public URL has been
created from this environment because the GitHub repository requires the
owner's account and Pages must be enabled in the repository settings. The
`dist/` folder can be deployed immediately with Netlify Drop.
