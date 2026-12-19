# GitHub Pages deployment

TimeLoom can be published at https://resarytrew.github.io/time/ while keeping
Tuqo and Firebase unchanged.

## One-time settings

1. Open https://github.com/resarytrew/time/settings/pages and set
   **Build and deployment → Source → GitHub Actions**.
2. Open **Firebase Console → Authentication → Settings → Authorized domains**,
   and add `resarytrew.github.io` (hostname only, without `/time/`).
   This is needed for Google sign-in and other Firebase Authentication flows.
3. On the first deployment, visit https://resarytrew.github.io/time/ and check
   the demo images, sign-in, project creation, editing, and shared timelines.

## Automatic publishing

The **Timeline checks** workflow runs on pull requests, pushes and manual dispatch.
Only successful runs on `main` from a push or manual dispatch can publish.
The verify job tests the client, Firebase rules, both builds and asset paths.
It uploads the verified Pages build as an artifact in the same workflow run.
The publish job needs verify and calls the reusable `pages.yml` workflow.
It deploys that artifact without rebuilding. Firebase rules have a separate release process.

For testing the Pages build locally:

```bash
bun install
GITHUB_PAGES=true npm run build
npm run preview
```

Local development and Tuqo builds continue to use `base: '/'` when
`GITHUB_PAGES` is unset. Static files from `src/assets` continue to be copied
to `dist/src/assets` by the existing Vite plugin. Legacy built-in image URLs
stored in Firebase are resolved at runtime and saved back in portable form.

## Sharing and embedding

Copy a timeline link from **Экспорт и доступ**. On GitHub Pages it has the form:

```text
https://resarytrew.github.io/time/?timeline=TIMELINE_ID
```

To embed a public/unlisted timeline, append `&embed=1` and use the iframe code
provided by the app. A private timeline still requires permission to view.
The app is static, but Firebase remains the backend for accounts, events,
processes, and collaboration. MCP/server endpoints are not hosted by Pages.

## If deployment fails

- Check **Actions → Timeline checks** for the failure.
- If the Pages setup action fails, first enable **GitHub Actions** as the Pages
  source in the repository settings.
- If Google sign-in fails, ensure `resarytrew.github.io` is an authorized
  Firebase Authentication domain.
- If the demo images do not load, inspect requests to `/time/space/` and
  `/time/src/assets/`, not the domain root.
