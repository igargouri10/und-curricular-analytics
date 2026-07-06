# Adding More Degree Programs

Each program needs one required degree-plan CSV export and one optional details CSV. A separate curriculum CSV can still be used, but it is not required when the degree-plan CSV already includes the full course list and the `Term` column.

## Required Files

- `Program Name - Degree Plan.csv`

This CurricularAnalytics-style file must include course IDs, prerequisites, corequisites, credit hours, and term placement.

## Optional Curriculum File

- `Program Name - Curriculum.csv`

Use this only if your degree-plan CSV does not include the full curriculum course data.

## Optional File

- `Program Name - Course Details.csv`

Use this file for visual overlays that do not belong in the core curriculum export:

- DFW rate
- waitlist length
- number of terms offered per year
- exact offered terms
- equity-gap flags
- course-level complexity, blocking, and delay metrics if you have them outside the main CSV

Start from:

```text
templates/course-details-template.csv
```

## Convert CSVs To JSON

Degree-plan only:

```powershell
node scripts\convert-csv-to-json.mjs "path\Program - Degree Plan.csv" data\program-id.json
```

Curriculum plus degree plan:

```powershell
node scripts\convert-csv-to-json.mjs "path\Program - Curriculum.csv" "path\Program - Degree Plan.csv" data\program-id.json
```

Degree plan plus course details:

```powershell
node scripts\convert-csv-to-json.mjs "path\Program - Degree Plan.csv" "path\Program - Course Details.csv" data\program-id.json
```

Curriculum plus degree plan plus course details:

```powershell
node scripts\convert-csv-to-json.mjs "path\Program - Curriculum.csv" "path\Program - Degree Plan.csv" "path\Program - Course Details.csv" data\program-id.json
```

## Register The Program

Add the generated JSON to `data/programs.json`:

```json
{
  "id": "program-id",
  "name": "Program Name",
  "college": "College of Engineering and Mines",
  "department": "Department Name",
  "degreeLevel": "Bachelor of Science",
  "degreeType": "BS",
  "path": "data/program-id.json"
}
```

Refresh the page and the new program appears under:

```text
College -> Department -> Degree level -> Degree/program
```

Use the same `college` and `department` values consistently so related programs group together. For example, a future Mechanical Engineering master's or PhD should use:

```json
{
  "college": "College of Engineering and Mines",
  "department": "Mechanical Engineering",
  "degreeLevel": "Master's"
}
```

Recommended degree-level labels:

- `Associate`
- `Bachelor of Science`
- `Master's`
- `PhD`

## Build A Full Registry From Assessment CSV

If you have UND's assessment/contact CSV with college, department, curriculum, credential, and degree fields, generate the dropdown registry with:

```powershell
node scripts\build-program-registry.mjs "C:\Users\ismail.gargouri\Downloads\Assessment Cycle & Contacts(Assessment Cycle & Contacts).csv"
```

The script keeps existing JSON paths for programs that already have graph data and adds the rest as planned programs. Planned programs appear in the dropdown as disabled options until their curriculum and degree-plan JSON files are created.
