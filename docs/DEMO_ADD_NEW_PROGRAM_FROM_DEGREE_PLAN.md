# Demo: Add A New Degree Program From One Degree-Plan CSV

This guide is for someone who has never used this project before. It explains how to add a new program to the UND curricular path platform when you already have one degree-plan CSV file ready.

The degree-plan CSV must include the full course list and a `Term` column. If your CSV came from the same Julia/CurricularAnalytics workflow as the current files, it is probably ready.


### IMPORTANT: Make sure to change the example paths given below to your current paths you have for any file or folder

## What You Need

- The project folder:

```text
C:\Users\your.user.name\Desktop\curricular-analytics-project
```

- A degree-plan CSV, for example:

```text
C:\Users\your.user.name\Downloads\Cybersecurity Engineering - Degree Plan.csv
```

- Node.js installed.

Check Node in PowerShell:

```powershell
node -v
```

If PowerShell blocks `npm`, that is okay. This workflow does not need `npm`.

## Step 1: Open The Project In VS Code

1. Open VS Code.
2. Choose `File > Open Folder`.
3. Open:

```text
C:\Users\your.user.name\Desktop\curricular-analytics-project
```

4. Open a terminal in VS Code:

```text
Terminal > New Terminal
```

Your terminal should start in the project folder. If it does not, run:

```powershell
cd C:\Users\your.user.name\Desktop\curricular-analytics-project
```

## Step 2: Confirm The CSV Has The Required Columns

Open the CSV in Excel, VS Code, or Notepad and make sure it has a header row like this:

```csv
Course ID,Course Name,Prefix,Number,Prerequisites,Corequisites,Strict-Corequisites,Credit Hours,Institution,Canonical Name,Term
```

The most important columns are:

- `Course ID`
- `Course Name`
- `Prefix`
- `Number`
- `Prerequisites`
- `Corequisites`
- `Strict-Corequisites`
- `Credit Hours`
- `Term`

If the file does not have a `Term` column, the app cannot know which semester column to place each course in.

## Step 3: Choose A Safe Output Filename

Each program needs its own JSON file in the `data` folder.

Good examples:

```text
data\computer-science-bs.json
data\cybersecurity-engineering-bs.json
data\mechanical-engineering-ms.json
```

Do not reuse an existing output filename unless you intentionally want to overwrite that program.

For example, this command is wrong for Cybersecurity Engineering because it overwrites Computer Science:

```powershell
node scripts\convert-csv-to-json.mjs "C:\Users\your.user.name\Downloads\Cybersecurity Engineering - Degree Plan.csv" data\computer-science-bs.json
```

Use a new filename instead:

```powershell
node scripts\convert-csv-to-json.mjs "C:\Users\your.user.name\Downloads\Cybersecurity Engineering - Degree Plan.csv" data\cybersecurity-engineering-bs.json
```

## Step 4: Convert The Degree-Plan CSV To JSON

Run this command from the project folder:

```powershell
node scripts\convert-csv-to-json.mjs "C:\Users\your.user.name\Downloads\Cybersecurity Engineering - Degree Plan.csv" data\cybersecurity-engineering-bs.json
```

If it works, the terminal may not print anything. That is normal. Check that the new file exists:

```powershell
Get-Item data\cybersecurity-engineering-bs.json
```

You can also quickly inspect the generated program:

```powershell
node -e "const p=require('./data/cybersecurity-engineering-bs.json'); console.log(p.curriculum, p.degreePlan, p.metrics.courseCount, p.metrics.totalCredits, p.metrics.termCount)"
```

You should see the program name, number of courses, total credits, and number of terms.

## Step 5: Register The Program In `data/programs.json`

Open:

```text
data\programs.json
```

Search for the program name. If the program is already in the registry from the assessment CSV, it may look like this:

```json
{
  "id": "cybersecurity-engineering-bs",
  "name": "Cybersecurity Engineering BS",
  "college": "College of Engineering and Mines",
  "department": "School of Electrical Engineering & Computer Science",
  "degreeLevel": "Bachelor of Science",
  "degreeType": "BS",
  "path": "",
  "status": "planned"
}
```

Change it to:

```json
{
  "id": "cybersecurity-engineering-bs",
  "name": "Cybersecurity Engineering BS",
  "college": "College of Engineering and Mines",
  "department": "School of Electrical Engineering & Computer Science",
  "degreeLevel": "Bachelor of Science",
  "degreeType": "BS",
  "path": "data/cybersecurity-engineering-bs.json",
  "status": "available"
}
```

If the program is not already in `data/programs.json`, add a new entry inside the top-level array:

```json
{
  "id": "cybersecurity-engineering-bs",
  "name": "Cybersecurity Engineering BS",
  "college": "College of Engineering and Mines",
  "department": "School of Electrical Engineering & Computer Science",
  "degreeLevel": "Bachelor of Science",
  "degreeType": "BS",
  "path": "data/cybersecurity-engineering-bs.json",
  "status": "available"
}
```

Important JSON rule: every entry must be separated by a comma, except the last one.

## Step 6: Validate `programs.json`

Run:

```powershell
node -e "JSON.parse(require('fs').readFileSync('data/programs.json','utf8')); console.log('programs.json is valid')"
```

If you see:

```text
programs.json is valid
```

then the registry file is okay.

If you see an error, it is usually caused by:

- a missing comma between entries
- an extra comma after the last entry
- an unclosed quote
- an unclosed `{ }` or `[ ]`

## Step 7: Start The Local App

In the project folder, run:

```powershell
node scripts\serve.mjs
```

Leave this terminal open.

You should see:

```text
UND curricular paths prototype: http://127.0.0.1:4173
```

Open the app at:

```text
http://127.0.0.1:4173
```

Do not open `index.html` directly with a `file:///` URL. The app needs the local server so it can load JSON files.

## Step 8: Load The New Program In The App

Use the dropdowns:

```text
College -> Department -> Degree level -> Degree/program
```

For Cybersecurity Engineering BS, likely choose:

```text
College: College of Engineering and Mines
Department: School of Electrical Engineering & Computer Science
Degree level: Bachelor of Science
Degree/program: Cybersecurity Engineering BS
```

If the program appears with `(no graph data yet)`, then `data/programs.json` still does not have the correct `path`.

If the program does not appear at all, then the program needs to be added to `data/programs.json`.

## Step 9: Troubleshooting

### The app still shows the old version

Refresh the browser:

```text
Ctrl + R
```

If needed, hard refresh:

```text
Ctrl + Shift + R
```

### I accidentally overwrote another JSON file

Regenerate the overwritten program with its original degree-plan CSV.

Example:

```powershell
node scripts\convert-csv-to-json.mjs "C:\Users\ismail.gargouri\Downloads\Computer_Science_BS_Degree_Plan(in).csv" data\computer-science-bs.json
```

### The graph is blank

Check that the generated JSON has valid terms:

```powershell
node -e "const p=require('./data/cybersecurity-engineering-bs.json'); console.log(p.courses.filter(c => !c.term || c.term < 1).length)"
```

The output should be:

```text
0
```

If it is greater than `0`, the degree-plan CSV may not have valid term values.

### The program is disabled in the dropdown

Open `data/programs.json` and check:

```json
"path": "data/cybersecurity-engineering-bs.json",
"status": "available"
```

### Node works but npm is blocked

That is fine for this workflow. You only need:

```powershell
node
```

You do not need:

```powershell
npm install
npm run dev
```

## Quick Full Example

From the project folder:

```powershell
node scripts\convert-csv-to-json.mjs "C:\Users\your.user.name\Downloads\Cybersecurity Engineering - Degree Plan.csv" data\cybersecurity-engineering-bs.json
node -e "const p=require('./data/cybersecurity-engineering-bs.json'); console.log(p.curriculum, p.metrics.courseCount, p.metrics.totalCredits, p.metrics.termCount)"
node -e "JSON.parse(require('fs').readFileSync('data/programs.json','utf8')); console.log('programs.json is valid')"
node scripts\serve.mjs
```

Then open:

```text
http://127.0.0.1:4173
```
