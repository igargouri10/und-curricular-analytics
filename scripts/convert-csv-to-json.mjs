import { readFile, writeFile } from "node:fs/promises";
import { basename } from "node:path";

const args = process.argv.slice(2);

if (args.length < 1) {
  console.error("Usage:");
  console.error("  node scripts/convert-csv-to-json.mjs <degree-plan.csv> [course-details.csv] [output.json]");
  console.error("  node scripts/convert-csv-to-json.mjs <curriculum.csv> <degree-plan.csv> [course-details.csv] [output.json]");
  process.exit(1);
}

const parsedArgs = parseArguments(args);
const { curriculumPath, degreePlanPath, detailsPath, outputPath } = parsedArgs;

const degreePlanText = await readFile(degreePlanPath, "utf8");
const curriculumText = curriculumPath ? await readFile(curriculumPath, "utf8") : degreePlanText;
const degreePlanRows = parseCurricularCsv(degreePlanText);
const curriculumRows = curriculumPath ? parseCurricularCsv(curriculumText) : degreePlanRows;
const metadata = parseMetadata(degreePlanText);
const termByCourseId = new Map(degreePlanRows.map((row) => [row["Course ID"], Number(row.Term || 0)]));
const detailsByCourseId = detailsPath ? parseCourseDetailsCsv(await readFile(detailsPath, "utf8")) : new Map();

const courses = curriculumRows.map((row) => ({
  ...detailsByCourseId.get(row["Course ID"]),
  id: row["Course ID"],
  name: tidyName(row["Course Name"]),
  prefix: row.Prefix,
  number: row.Number,
  credits: Number(row["Credit Hours"] || 0),
  term: termByCourseId.get(row["Course ID"]) || 0,
  prerequisites: splitRefs(row.Prerequisites),
  corequisites: splitRefs(row.Corequisites),
  strictCorequisites: splitRefs(row["Strict-Corequisites"]),
  delay: nullableNumber(detailsByCourseId.get(row["Course ID"])?.delay),
  blocking: nullableNumber(detailsByCourseId.get(row["Course ID"])?.blocking),
  complexity: nullableNumber(detailsByCourseId.get(row["Course ID"])?.complexity),
  dfwRate: nullableNumber(detailsByCourseId.get(row["Course ID"])?.dfwRate),
  waitlistLength: nullableNumber(detailsByCourseId.get(row["Course ID"])?.waitlistLength),
  termsOfferedPerYear: nullableNumber(detailsByCourseId.get(row["Course ID"])?.termsOfferedPerYear),
  offeredTerms: detailsByCourseId.get(row["Course ID"])?.offeredTerms || [],
  equityGaps: detailsByCourseId.get(row["Course ID"])?.equityGaps || {
    firstGen: false,
    gender: false,
    major: false,
    urm: false,
    transfer: false,
  },
})).map((course) => ({
  ...course,
  dfwRate: normalizeRate(course.dfwRate),
}));

const longestPath = findLongestPrerequisitePath(courses);
const termCredits = new Map();
courses.forEach((course) => {
  termCredits.set(course.term, (termCredits.get(course.term) || 0) + course.credits);
});

const creditValues = [...termCredits.values()];
const averageCredits = sum(creditValues) / creditValues.length;
const maxCredits = Math.max(...creditValues);
const minCredits = Math.min(...creditValues);

const program = {
  id: slug(`${metadata.Curriculum || basename(degreePlanPath, ".csv")} ${metadata["Degree Plan"] || ""} ${metadata["Degree Type"] || ""}`),
  institution: metadata.Institution || "",
  curriculum: metadata.Curriculum || "",
  degreePlan: metadata["Degree Plan"] || "",
  degreeType: metadata["Degree Type"] || "",
  systemType: metadata["System Type"] || "",
  cip: metadata.CIP || "",
  metrics: {
    totalCredits: sum(courses.map((course) => course.credits)),
    courseCount: courses.length,
    termCount: Math.max(...courses.map((course) => course.term)),
    maxCredits,
    maxCreditsTerm: [...termCredits.entries()].find(([, credits]) => credits === maxCredits)?.[0] || null,
    minCredits,
    minCreditsTerm: [...termCredits.entries()].find(([, credits]) => credits === minCredits)?.[0] || null,
    averageCredits,
    creditStdDev: standardDeviation(creditValues, averageCredits),
    curricularComplexity: null,
    blockingFactor: null,
    delayFactor: null,
  },
  longestPath,
  courses,
};

const json = `${JSON.stringify(program, null, 2)}\n`;

if (outputPath) {
  await writeFile(outputPath, json);
} else {
  process.stdout.write(json);
}

function parseArguments(args) {
  const jsonIndex = args.findIndex((arg) => arg.toLowerCase().endsWith(".json"));
  const outputPath = jsonIndex >= 0 ? args[jsonIndex] : null;
  const csvArgs = args.filter((_, index) => index !== jsonIndex);

  if (csvArgs.length === 1) {
    return {
      curriculumPath: null,
      degreePlanPath: csvArgs[0],
      detailsPath: null,
      outputPath,
    };
  }

  if (csvArgs.length === 2) {
    const [firstCsv, secondCsv] = csvArgs;
    if (looksLikeDegreePlan(firstCsv) && !looksLikeDegreePlan(secondCsv)) {
      return {
        curriculumPath: null,
        degreePlanPath: firstCsv,
        detailsPath: secondCsv,
        outputPath,
      };
    }

    return {
      curriculumPath: firstCsv,
      degreePlanPath: secondCsv,
      detailsPath: null,
      outputPath,
    };
  }

  if (csvArgs.length >= 3) {
    return {
      curriculumPath: csvArgs[0],
      degreePlanPath: csvArgs[1],
      detailsPath: csvArgs[2],
      outputPath,
    };
  }

  throw new Error("Could not parse converter arguments");
}

function looksLikeDegreePlan(path) {
  return /degree[\s_-]*plan/i.test(path);
}

function parseMetadata(text) {
  const metadata = {};
  for (const row of parseCsv(text)) {
    if (row[0] === "Courses") break;
    if (row[0]) metadata[row[0]] = row[1] || "";
  }
  return metadata;
}

function parseCurricularCsv(text) {
  const rows = parseCsv(text);
  const headerIndex = rows.findIndex((row) => row[0] === "Course ID");
  if (headerIndex < 0) {
    throw new Error("Could not find Course ID header");
  }

  const headers = rows[headerIndex];
  return rows.slice(headerIndex + 1)
    .filter((row) => row.some(Boolean))
    .map((row) => Object.fromEntries(headers.map((header, index) => [header, row[index] || ""])));
}

function parseCourseDetailsCsv(text) {
  const rows = parseCsv(text).filter((row) => row.some(Boolean));
  if (rows.length === 0) return new Map();

  const headers = rows[0];
  return new Map(rows.slice(1).map((row) => {
    const item = Object.fromEntries(headers.map((header, index) => [header, row[index] || ""]));
    return [item["Course ID"], {
      complexity: item.Complexity,
      blocking: item.Blocking,
      delay: item.Delay,
      dfwRate: item["DFW Rate"],
      waitlistLength: item["Waitlist Length"],
      termsOfferedPerYear: item["Terms Offered Per Year"],
      offeredTerms: splitRefs(item["Offered Terms"]).map(Number).filter(Number.isFinite),
      equityGaps: {
        firstGen: parseBoolean(item["First Gen Equity Gap"]),
        gender: parseBoolean(item["Gender Equity Gap"]),
        major: parseBoolean(item["Major Equity Gap"]),
        urm: parseBoolean(item["URM Equity Gap"]),
        transfer: parseBoolean(item["Transfer Equity Gap"]),
      },
    }];
  }));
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

function splitRefs(value) {
  return value ? value.split(";").map((item) => item.trim()).filter(Boolean) : [];
}

function nullableNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function normalizeRate(value) {
  if (value === null || value === undefined) return null;
  return value > 1 ? value / 100 : value;
}

function parseBoolean(value) {
  return ["1", "true", "yes", "y"].includes(String(value || "").trim().toLowerCase());
}

function findLongestPrerequisitePath(courses) {
  const courseById = new Map(courses.map((course) => [course.id, course]));
  const memo = new Map();

  function bestPathEndingAt(courseId) {
    if (memo.has(courseId)) return memo.get(courseId);
    const course = courseById.get(courseId);
    if (!course || course.prerequisites.length === 0) {
      const path = [courseId];
      memo.set(courseId, path);
      return path;
    }

    const bestPrereqPath = course.prerequisites
      .map(bestPathEndingAt)
      .sort((a, b) => b.length - a.length)[0] || [];
    const path = [...bestPrereqPath, courseId];
    memo.set(courseId, path);
    return path;
  }

  return courses
    .map((course) => bestPathEndingAt(course.id))
    .sort((a, b) => b.length - a.length)[0] || [];
}

function tidyName(name) {
  return name.replace(/\s+\(([^)]+)\)\s*$/, (match, duplicate) => {
    const base = name.slice(0, -match.length);
    return base === duplicate ? "" : match;
  });
}

function sum(values) {
  return values.reduce((total, value) => total + value, 0);
}

function standardDeviation(values, average) {
  const variance = sum(values.map((value) => (value - average) ** 2)) / values.length;
  return Math.sqrt(variance);
}

function slug(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}
