import { readFile, writeFile } from "node:fs/promises";

const [assessmentCsvPath, existingProgramsPath = "data/programs.json", outputPath = "data/programs.json"] = process.argv.slice(2);

if (!assessmentCsvPath) {
  console.error("Usage: node scripts/build-program-registry.mjs <assessment-cycle.csv> [existing-programs.json] [output-programs.json]");
  process.exit(1);
}

const assessmentRows = parseTable(await readFile(assessmentCsvPath, "utf8"));
const existingPrograms = JSON.parse(await readFile(existingProgramsPath, "utf8"));
const existingByKey = new Map(existingPrograms.map((program) => [registryKey(program), program]));
const existingByName = new Map(existingPrograms.map((program) => [normalize(program.name), program]));

const registry = [];
const seen = new Set();

for (const row of assessmentRows) {
  const college = normalizeCollegeName(row.College);
  const department = clean(row.Department);
  const programName = clean(row.Curriculum || row.Program);
  const credential = clean(row.Credential);
  const degreeLevel = normalizeDegreeLevel(row["Degree Level"], row["Degree Type"]);
  const degreeType = credential || clean(row["Degree Type"]);

  if (!college || !department || !programName) continue;

  const baseEntry = {
    id: slug(programName),
    name: programName,
    college,
    department,
    programArea: clean(row["Program Area"]),
    program: clean(row.Program),
    degreeLevel,
    degreeType,
    credential,
    status: "planned",
    path: "",
    contacts: {
      departmentChair: clean(row["Department Chair"]),
      departmentChairEmail: clean(row["DC Email"]),
      deanOfficeContact: clean(row["Dean Office Contact"]),
      deanOfficeEmail: clean(row["DO Email"]),
      dean: clean(row.Dean),
      deanEmail: clean(row["Dean Email"]),
    },
    assessment: {
      accreditor: clean(row.Accreditor),
      accreditorAbbreviation: clean(row["Accreditor Abbreviation"]),
      accreditationCycle: clean(row["Accreditation Cycle"]),
      lastVisit: clean(row["Last Visit"]),
      nextVisit: clean(row["Next Visit"]),
      nextReportDue: clean(row["Next Report Due"]),
      dataReportedFor: clean(row["Data Reported for"]),
      cohort: clean(row.Cohort),
      comments: clean(row.Comments),
    },
  };

  const match = existingByKey.get(registryKey(baseEntry)) ||
    existingByName.get(normalize(baseEntry.name)) ||
    findLooseExistingMatch(existingPrograms, baseEntry);

  const entry = match ? {
    ...baseEntry,
    id: match.id,
    name: match.name || baseEntry.name,
    path: match.path,
    status: match.path ? "available" : "planned",
  } : baseEntry;

  const key = `${normalize(entry.college)}|${normalize(entry.department)}|${normalize(entry.degreeLevel)}|${normalize(entry.name)}`;
  if (seen.has(key)) continue;
  seen.add(key);
  registry.push(entry);
}

for (const program of existingPrograms) {
  if (registry.some((entry) => entry.path && entry.path === program.path)) continue;
  registry.push({
    ...program,
    college: program.college || "Unassigned College",
    department: program.department || "Unassigned Department",
    degreeLevel: program.degreeLevel || "Unassigned Degree Level",
    degreeType: program.degreeType || "",
    status: program.path ? "available" : "planned",
  });
}

registry.sort((a, b) => [
  a.college.localeCompare(b.college),
  a.department.localeCompare(b.department),
  degreeLevelRank(a.degreeLevel) - degreeLevelRank(b.degreeLevel),
  a.name.localeCompare(b.name),
].find((value) => value !== 0) || 0);

await writeFile(outputPath, `${JSON.stringify(registry, null, 2)}\n`);

function parseTable(text) {
  const rows = parseCsv(text).filter((row) => row.some(Boolean));
  const headers = rows[0];
  return rows.slice(1).map((row) => Object.fromEntries(headers.map((header, index) => [header, row[index] || ""])));
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let value = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];

    if (char === '"' && quoted && next === '"') {
      value += '"';
      index += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      row.push(value);
      value = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && next === "\n") index += 1;
      row.push(value);
      rows.push(row);
      row = [];
      value = "";
    } else {
      value += char;
    }
  }

  if (value || row.length) {
    row.push(value);
    rows.push(row);
  }

  return rows;
}

function findLooseExistingMatch(existingPrograms, entry) {
  return existingPrograms.find((program) => {
    const sameCollege = !program.college || normalize(program.college) === normalize(entry.college);
    const sameDepartment = !program.department || normalize(program.department) === normalize(entry.department);
    const sameDegree = !program.degreeType || normalize(program.degreeType) === normalize(entry.degreeType);
    const similarName = normalize(entry.name).includes(normalize(program.name).replace(/\bbs\b/g, "").trim()) ||
      normalize(program.name).includes(normalize(entry.name).replace(/\bbs\b/g, "").trim());
    return sameCollege && sameDepartment && sameDegree && similarName;
  });
}

function registryKey(program) {
  return [
    normalize(program.college),
    normalize(program.department),
    normalize(program.degreeLevel),
    normalize(program.name),
  ].join("|");
}

function normalizeDegreeLevel(level, type) {
  const combined = normalize(`${level} ${type}`);
  if (combined.includes("doctoral") || combined.includes("phd")) return "PhD";
  if (combined.includes("master")) return "Master's";
  if (combined.includes("associate")) return "Associate";
  if (combined.includes("certificate")) return clean(type) || "Certificate";
  if (combined.includes("undergraduate") || combined.includes("bachelor")) return "Bachelor of Science";
  return clean(type || level) || "Unassigned Degree Level";
}

function degreeLevelRank(level) {
  return {
    "Associate": 1,
    "Bachelor of Science": 2,
    "Undergraduate Certificate": 3,
    "Certificate": 4,
    "Master's": 5,
    "Graduate Certificate": 6,
    "PhD": 7,
  }[level] || 99;
}

function clean(value) {
  return String(value || "").trim().replace(/\s+/g, " ");
}

function normalizeCollegeName(value) {
  const college = clean(value);
  if (college === "College of Engineering & Mines") return "College of Engineering and Mines";
  return college;
}

function normalize(value) {
  return clean(value).toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, " ").trim();
}

function slug(value) {
  return normalize(value).replace(/\s+/g, "-");
}
