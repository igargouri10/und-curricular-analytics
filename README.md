# UND Curricular Analytics

A dependency-free browser prototype for visualizing University of North Dakota degree plans, prerequisites, term sequencing, and program metrics.

The app uses JSON program files in `data/` and renders a course flow graph with term columns, course nodes, prerequisite/corequisite edges, hover details, and metric overlays.

## What this project does

- Loads a hierarchical program registry from `data/programs.json`
- Lets users filter by College, Department, Degree level, and program
- Renders term-by-term course sequencing for a selected degree plan
- Draws prerequisite and corequisite relationships as graph edges
- Highlights blocked courses, availability, DFW/waitlist risk, and equity-gap indicators
- Lets you try a what-if plan: drag a course to another term (hold first on a touch screen), or focus it and press Alt with an arrow key. Undo and Reset bring it back. Nothing is saved, and the program metrics stay those of the published plan
- Sorts the courses inside each term by units, complexity or DFW rate
- Supports optional course metadata overlays from CSV-derived JSON

## Example data

The prototype includes UND program data in `data/`, including a sample Geology BS plan and a registry of programs across colleges and departments.

## Project structure

- `index.html` — app shell, program filters, and UI layout
- `src/app.js` — graph renderer, interaction logic, and visualization options
- `src/what-if.js` — what-if plan logic (moves, sorting, prerequisite order), without any page code
- `src/motion.js` — small animation helpers; all of them respect the reduced-motion setting
- `src/styles.css` — layout, graph, and sidebar styling
- `data/programs.json` — hierarchical program registry
- `data/*.json` — degree plan and course metadata files
- `tests/` — unit tests, run with `node --test tests/`
- `scripts/serve.mjs` — lightweight static file server for local preview
- `scripts/convert-csv-to-json.mjs` — CSV-to-JSON conversion script
- `templates/course-details-template.csv` — optional course metadata template
- `templates/programs-template.json` — sample programs registry format
- `docs/LOCAL_SETUP.md` — local usage instructions
- `docs/ADDING_PROGRAMS.md` — guidance for adding new program data
- `docs/DATA_SCHEMA.md` — JSON schema and data expectations

## Local preview

From the project root, run:

```powershell
node scripts/serve.mjs
```

Then open the app in your browser at:

```text
http://127.0.0.1:4173
```

If `node` is not on your PATH, use your local Node installation path instead.

## Converting CSV exports

The converter accepts either:

- a degree-plan CSV by itself, or
- a curriculum CSV plus a degree-plan CSV.

A standalone degree-plan CSV is sufficient when it already contains all course rows and a `Term` column.

### Degree-plan only

```powershell
node scripts/convert-csv-to-json.mjs "path\to\Degree Plan.csv" data\output-program.json
```

### Curriculum + degree-plan

```powershell
node scripts/convert-csv-to-json.mjs "path\to\Curriculum.csv" "path\to\Degree Plan.csv" data\output-program.json
```

### With course details overlay

```powershell
node scripts/convert-csv-to-json.mjs "path\to\Curriculum.csv" "path\to\Degree Plan.csv" templates\course-details-template.csv data\output-program.json
```

If no output path is specified, the converter prints JSON to the terminal.

## Recommended workflow

1. Export curriculum and degree plan data from CurricularAnalytics.
2. Optionally generate course metadata for DFW, waitlist, offerings, and equity gaps.
3. Convert the source CSVs into normalized JSON with `scripts/convert-csv-to-json.mjs`.
4. Add the resulting JSON program file to `data/programs.json`.
5. Open the app and choose the new program from the filters.

## Suggested repository description

UND Curricular Analytics — dependency-free web prototype for visualizing UND degree plans, prerequisites, term sequencing, and program metrics from converted CSV/JSON curriculum data.
