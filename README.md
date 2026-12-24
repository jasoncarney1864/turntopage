# Turn to Page

Branching study books for certification exams. Each book is a short story where the
reader makes the calls a real engineer would make, and the ending reviews every choice.

The site is fully static: no server, no accounts, no tracking. Progress is saved only in
the reader's own browser.

## Layout

| Path | What it is |
|---|---|
| `books/<id>.json` | One file per book. The file name is the web address, so `az-104.json` is served at `/az-104/`. |
| `src/engine.js` | The reader. Plays any book file; nothing in it is specific to one exam. |
| `src/style.css` | Shared styles and self-hosted fonts. |
| `src/logo.svg` | The mark. `favicon.svg` is a copy; the two PNG icons are rendered from it. |
| `site.json` | Site name, tagline and the disclaimer shown on every page. |
| `scripts/check.mjs` | Finds mistakes that would strand a reader. |
| `scripts/build.mjs` | Builds `dist/`: the shelf, the about page and one page per book. |
| `scripts/pdf.mjs` | Renders each book's print edition to PDF from the built page. |

## Commands

```bash
npm install          # only needed for the PDF step (Playwright)
npm run check        # validate every book
npm run build        # build dist/
npm run pdf          # render print PDFs into dist/
npm run all          # all three, in order (what CI runs)
npm run serve        # preview dist/ locally
```

## Adding a book

Add `books/<id>.json`, run `npm run check`, and it appears on the shelf at the next build.
No code changes are needed.

```jsonc
{
  "id": "az-104",                 // lowercase, becomes the web address
  "exam": "AZ-104",
  "vendor": "Microsoft",
  "title": "The Landing Zone",
  "tagline": "One line under the title.",
  "blurb": "Two sentences for the shelf card.",
  "factCheck": "When and against what the facts were checked.",
  "icon": "landing",              // optional shelf icon: book, vending, landing, pipeline, network, shield, cluster, blueprint, pulse, radar, pause, umbrella, bell
  "theme": { "line": ["#0b5c73", "#3fb1c9"], "band": ["#0b5c73", "#0a3442"] },  // optional [light, dark]
  "printSeed": 20261207,          // any number; fixes the scorecard numbering in print
  "points": { "good": 3, "okay": 1, "bad": -2 },

  // Stops on the route map, in order. "act" is the heading shown above a section.
  "stations": [{ "id": "subs", "label": "Subscriptions", "short": "Subs", "act": "Governance" }],

  // What a choice teaches. Shown in coach mode, the debrief and the print scorecard key.
  "outcomes": {
    "sub-a": { "station": "subs", "grade": "good", "concept": "…", "why": "…" }
  },

  // The first section is where the story starts. Section numbers follow this order.
  "sections": [
    { "id": "start", "station": "subs", "title": "…", "text": ["paragraph", "paragraph"],
      "choices": [{ "text": "…", "to": "next-section", "outcome": "sub-a" }] },
    { "id": "launch", "title": "…", "text": ["…"], "final": true },          // exactly one
    { "id": "end-a", "title": "…", "text": ["…"], "ending": { "min": 44 } }  // picked by score
  ]
}
```

Books about code can show it. Text between backticks is set as `inline code`. An item in a
section's `text` may be a block, `{ "code": "…", "say": "…" }`, where `say` is what the narrator
reads aloud instead. A choice may carry a `code` block under its `text`; the narrator reads only
the `text`, so it has to make sense without the code.

A choice without an `outcome` is an ungraded "turn the page". The reader reaches an ending
only from the `final` section: the highest ending whose `min` the score meets.

The checker fails the build when a choice leads nowhere, a section cannot be reached or
cannot reach the final section, an ending's score can never happen, or a loop in the story
would let a reader gain points by going round it.

## Content rules

- Original scenarios only. No real exam questions.
- No personal details of any real person.
- Say in `factCheck` when the facts were checked and against which sources.

## Hosting

Azure Static Web Apps. `.github/workflows/site.yml` checks, builds and deploys `dist/` on
every push to `main`, and gives each pull request its own preview address. The deploy step
is skipped until the `AZURE_STATIC_WEB_APPS_API_TOKEN` secret is set.

While Actions cannot run, `scripts/cloud-shell-deploy.sh <book-id>` does the same from Azure Cloud
Shell: it narrates the book, builds, checks that no live book would vanish, and deploys. A new book's
print PDF goes in `print/`, because Cloud Shell cannot render it.

The fonts in `src/fonts/` (Figtree, Literata) are under the SIL Open Font License; the
licence texts sit next to them.
