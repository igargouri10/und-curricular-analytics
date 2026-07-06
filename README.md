# UND Curricular Paths Prototype

This is a local, dependency-free prototype for a UCSD-style dynamic curricular path viewer for the University of North Dakota.

The app reads program JSON files from `data/`, lets users choose College -> Department -> Degree level -> Degree/program, renders term columns, course nodes, prerequisite/corequisite edges, dynamic hover highlighting, visual overlays, and a metrics/options sidebar.

## Current Program

- University of North Dakota
- Geology, BS
- 125 credits
- 49 courses
- 8 semesters

## Data Flow

The recommended long-term workflow is:

1. Export `Curriculum.csv` and `Degree Plan.csv` from your Julia/CurricularAnalytics process.
2. Optionally create a course-details CSV for DFW, waitlist, course availability, and equity-gap overlays.
3. Convert the CSVs into a normalized JSON file in `data/`.
4. Add the JSON file to `data/programs.json`.
5. Run or publish the web app.

The current prototype includes the converted Geology BS data directly in `data/geology-bs.json`.

## Project Map

- `index.html` - app shell and sidebar controls
- `src/app.js` - graph renderer, hover interactions, and visualization options
- `src/styles.css` - graph/sidebar styling
- `data/programs.json` - hierarchical registry of colleges, departments, degree levels, and degree programs
- `data/geology-bs.json` - sample converted UND Geology BS program
- `scripts/serve.mjs` - local static server
- `scripts/convert-csv-to-json.mjs` - CSV-to-JSON converter
- `templates/course-details-template.csv` - optional overlay metadata template
- `templates/programs-template.json` - example program registry
- `docs/LOCAL_SETUP.md` - local setup commands
- `docs/ADDING_PROGRAMS.md` - workflow for adding new degrees
- `docs/DATA_SCHEMA.md` - JSON schema used by the app

## Local Preview

Run the static server with the bundled Node runtime:

```powershell
& 'C:\Users\ismail.gargouri\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe' scripts\serve.mjs
```

Then open:

```text
http://127.0.0.1:4173
```

## Converting CSV Exports

The converter accepts either a degree-plan CSV by itself, or a curriculum CSV plus a degree-plan CSV. A degree-plan CSV is enough when it already contains all course rows plus the `Term` column.

Degree-plan only:

```powershell
& 'C:\Users\ismail.gargouri\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe' scripts\convert-csv-to-json.mjs `
  'C:\Users\ismail.gargouri\Downloads\Computer_Science_BS_Degree_Plan(in).csv' `
  data\computer-science-bs.json
```

Without course details:

```powershell
& 'C:\Users\ismail.gargouri\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe' scripts\convert-csv-to-json.mjs `
  'C:\Users\ismail.gargouri\Downloads\Geology BS - Curriculum.csv' `
  'C:\Users\ismail.gargouri\Downloads\Geology BS - Degree Plan.csv' `
  data\geology-bs.generated.json
```

With course details:

```powershell
& 'C:\Users\ismail.gargouri\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe' scripts\convert-csv-to-json.mjs `
  'C:\Users\ismail.gargouri\Downloads\Geology BS - Curriculum.csv' `
  'C:\Users\ismail.gargouri\Downloads\Geology BS - Degree Plan.csv' `
  templates\course-details-template.csv `
  data\geology-bs.generated.json
```

If no output path is provided, the JSON is printed to the terminal.

## Next Steps

- Replace the dependency-free renderer with a React/TypeScript app once Node/npm are available.
- Add program selection for multiple UND degree plans.
- Connect real DFW, waitlist, offering frequency, and equity-gap datasets.
- Add publication packaging once the hosting target is selected.
