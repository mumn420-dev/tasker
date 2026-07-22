# 🚀 HeroTrack

A playful daily-mission tracker for kids — register a hero, give them missions,
watch their daily and weekly progress fill up, and review monthly reports.

Originally a Python/Tkinter desktop app, rebuilt here as a dependency-free
HTML/CSS/JS web app so it can run anywhere, including GitHub Pages.

## Features

- Register multiple children ("heroes"), each with an optional photo
- Add, complete, rename, and delete daily missions per child
- 7-day progress bar chart (Mon–Sun) and a circular weekly-target badge
- Automatic Monday reset: last week's stats are archived, missions clear for the new week
- Monthly/weekly report view with a breakdown of the last 4 weeks per child
- All data is saved to the browser's `localStorage`, so progress survives refreshes

## Project structure

```
herotrack/
├── index.html      # page structure
├── css/
│   └── style.css   # all styling
└── js/
    └── app.js       # app state, rendering, weekly reset logic
```

No build tools, bundlers, or npm packages — just static files.

## Running it locally

Just open `index.html` in a browser, or serve it locally:

```bash
# Python
python3 -m http.server 8000

# Node
npx serve .
```

Then visit `http://localhost:8000`.

## Publishing to GitHub Pages

1. Create a new repo on GitHub and push these files to the `main` branch:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: HeroTrack"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<repo-name>.git
   git push -u origin main
   ```
2. In the repo, go to **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to `Deploy from a branch`,
   branch `main`, folder `/ (root)`.
4. Save — your app will be live at
   `https://<your-username>.github.io/<repo-name>/` within a minute or two.

## Notes on data persistence

Data lives in the visiting browser's `localStorage`, per-device. There's no
backend, so it won't sync across devices. If you outgrow that, the next step
would be swapping the `saveState()`/`loadState()` functions in `js/app.js`
for calls to a small backend or a service like Firebase/Supabase.

## License

MIT — do whatever you'd like with it.
