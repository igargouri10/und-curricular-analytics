const state = {
  programs: [],
  program: null,
  programEntry: null,
  selectedProgramPath: null,
  selectedCourseId: null,
  hoveredCourseId: null,
  options: {
    courseNumberMode: "credits",
    lowDivisionDfwThreshold: 10,
    upperDivisionDfwThreshold: 10,
    nodeOutlineColor: "none",
    nodeOutlineThickness: "none",
    lineThickness: "none",
    lineColor: "none",
    linePattern: "none",
    complexityFormula: "curricularAnalytics",
    nodeShape: "none",
    showWaitlistIcon: true,
    showFirstGenEquityIcon: true,
    showGenderEquityIcon: true,
    showMajorEquityIcon: true,
    showUrmEquityIcon: true,
    showTransferEquityIcon: false,
    waitlistThreshold: 10,
    redundantRequisites: "dashed",
    highlightUnavailableTerms: true,
  },
};

const termNames = [
  "Fall Year 1",
  "Spring Year 1",
  "Fall Year 2",
  "Spring Year 2",
  "Fall Year 3",
  "Spring Year 3",
  "Fall Year 4",
  "Spring Year 4",
];

const byId = (id) => document.getElementById(id);

async function init() {
  const programs = await fetchJson("data/programs.json");
  state.programs = programs.map(normalizeProgramRegistryEntry);
  initOptions();
  initProgramFilters();
  renderLandingState();
  window.addEventListener("resize", debounce(drawEdges, 100));
  byId("graph-viewport").addEventListener("scroll", debounce(() => {
    if (state.selectedCourseId) positionCoursePopover(state.selectedCourseId);
  }, 50));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") hideCoursePopover();
  });
  document.addEventListener("pointerdown", (event) => {
    if (event.target.closest(".course") || event.target.closest(".course-popover")) return;
    clearCourseSelection();
  });
}

function normalizeProgramRegistryEntry(program) {
  return {
    ...program,
    college: normalizeCollegeName(program.college || "Unassigned College"),
    department: program.department || inferDepartment(program),
    degreeLevel: program.degreeLevel || inferDegreeLevel(program),
    degreeType: program.degreeType || inferDegreeType(program),
  };
}

function normalizeCollegeName(college) {
  if (college === "College of Engineering & Mines") return "College of Engineering and Mines";
  return college;
}

function inferDepartment(program) {
  if (/mechanical/i.test(program.name)) return "Mechanical Engineering";
  if (/petroleum/i.test(program.name)) return "Petroleum Engineering";
  if (/electrical|computer science/i.test(program.name)) return "School of Electrical Engineering and Computer Science";
  if (/geology|geological/i.test(program.name)) return "Geology and Geological Engineering";
  return "Unassigned Department";
}

function inferDegreeLevel(program) {
  if (/\bph\.?d\b|doctor/i.test(program.name)) return "PhD";
  if (/\bms\b|master/i.test(program.name)) return "Master's";
  if (/\bas\b|associate/i.test(program.name)) return "Associate";
  if (/\bbs\b|bachelor/i.test(program.name)) return "Bachelor of Science";
  return "Unassigned Degree Level";
}

function inferDegreeType(program) {
  const match = program.name.match(/\b(BS|MS|PhD|AS|BA|MA)\b/i);
  return match ? match[1].toUpperCase() : "";
}

function initProgramFilters() {
  ["college-select", "department-select", "degree-level-select", "program-select"].forEach((id) => {
    byId(id).addEventListener("change", handleProgramFilterChange);
  });

  populateSelect(byId("college-select"), uniqueValues(state.programs, "college"));
  syncProgramFilters({ preserve: false });
}

function handleProgramFilterChange(event) {
  const changedId = event.currentTarget.id;
  syncProgramFilters({ changedId, preserve: true });
  if (changedId === "program-select" && state.selectedProgramPath) {
    loadSelectedProgram();
  } else {
    renderLandingState();
  }
}

function syncProgramFilters({ changedId = null, preserve = true } = {}) {
  const collegeSelect = byId("college-select");
  const departmentSelect = byId("department-select");
  const degreeLevelSelect = byId("degree-level-select");
  const programSelect = byId("program-select");

  const college = collegeSelect.value || state.programs[0]?.college;
  if (!collegeSelect.value && college) collegeSelect.value = college;

  const departmentPool = state.programs.filter((program) => program.college === college);
  populateSelect(departmentSelect, uniqueValues(departmentPool, "department"), preserve ? departmentSelect.value : null);

  const department = departmentSelect.value;
  const degreePool = departmentPool.filter((program) => program.department === department);
  populateSelect(degreeLevelSelect, uniqueValues(degreePool, "degreeLevel"), preserve ? degreeLevelSelect.value : null);

  const degreeLevel = degreeLevelSelect.value;
  const programPool = degreePool.filter((program) => program.degreeLevel === degreeLevel);
  const programOptions = [{
    value: "",
    label: "Select a degree/program",
    disabled: false,
  }, ...programPool.map((program) => ({
    value: program.path,
    label: program.path ? program.name : `${program.name} (no graph data yet)`,
    disabled: !program.path,
  }))];
  populateSelect(programSelect, programOptions, preserve && changedId === "program-select" ? programSelect.value : "");

  state.selectedProgramPath = programOptions.some((option) => !option.disabled && option.value === programSelect.value)
    ? programSelect.value
    : "";
}

function populateSelect(select, entries, preferredValue = null) {
  const normalized = entries.map((entry) => typeof entry === "string" ? { value: entry, label: entry } : entry);
  const enabledEntries = normalized.filter((entry) => !entry.disabled);
  const valueToKeep = preferredValue && enabledEntries.some((entry) => entry.value === preferredValue)
    ? preferredValue
    : enabledEntries[0]?.value || normalized[0]?.value || "";

  select.replaceChildren(...normalized.map((entry) => {
    const option = document.createElement("option");
    option.value = entry.value;
    option.textContent = entry.label;
    option.disabled = Boolean(entry.disabled);
    return option;
  }));
  select.value = valueToKeep;
}

function uniqueValues(items, key) {
  return [...new Set(items.map((item) => item[key]).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

async function loadSelectedProgram() {
  if (state.selectedProgramPath) {
    await loadProgram(state.selectedProgramPath);
  } else {
    renderNoProgramState();
  }
}

function renderLandingState() {
  state.program = null;
  state.programEntry = null;
  state.selectedCourseId = null;
  state.hoveredCourseId = null;
  hideCoursePopover();
  byId("program-title").textContent = "Choose a Program";
  byId("sidebar-title").textContent = "Choose a Program";
  byId("metric-grid").replaceChildren();
  byId("longest-path").replaceChildren();
  byId("course-details").textContent = "Use the filters above to choose a college, department, degree level, and available degree/program.";
  byId("terms").replaceChildren(renderLandingPanel());
  byId("edge-layer").replaceChildren();
}

function renderLandingPanel() {
  const panel = document.createElement("section");
  panel.className = "landing-panel";
  panel.innerHTML = `
    <p class="eyebrow">UND Curricular Paths</p>
    <h2>Select a degree program</h2>
    <p>Choose a college, department, degree level, and degree/program from the dropdowns above to load an available curriculum graph.</p>
  `;
  return panel;
}

function initOptions() {
  document.querySelectorAll("[data-option]").forEach((control) => {
    const key = control.dataset.option;
    if (control.type === "checkbox") {
      control.checked = Boolean(state.options[key]);
    } else {
      control.value = state.options[key];
    }

    control.addEventListener("change", () => {
      state.options[key] = readOptionValue(control);
      if (state.program) {
        renderTerms(state.program);
        requestAnimationFrame(drawEdges);
      } else {
        renderLandingState();
      }
    });
  });
}

function readOptionValue(control) {
  if (control.type === "checkbox") return control.checked;
  if (control.type === "number") return Number(control.value || 0);
  return control.value;
}

async function fetchJson(path) {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`Unable to load ${path}`);
  }
  return response.json();
}

async function loadProgram(path) {
  state.selectedProgramPath = path;
  state.programEntry = state.programs.find((program) => program.path === path) || null;
  state.program = await fetchJson(path);
  state.selectedCourseId = null;
  state.hoveredCourseId = null;
  hideCoursePopover();
  renderProgram();
}

function renderProgram() {
  const program = state.program;
  const title = getProgramTitle(program);
  byId("program-title").textContent = title;
  byId("sidebar-title").textContent = title;
  renderMetrics(program);
  renderLongestPath(program);
  renderTerms(program);
  renderCourseDetails(null);
  requestAnimationFrame(drawEdges);
}

function renderNoProgramState() {
  state.program = null;
  state.programEntry = null;
  state.selectedCourseId = null;
  state.hoveredCourseId = null;
  hideCoursePopover();
  byId("program-title").textContent = "No Graph Data Yet";
  byId("sidebar-title").textContent = "No Graph Data Yet";
  byId("metric-grid").replaceChildren();
  byId("longest-path").replaceChildren();
  byId("course-details").textContent = "This program is in the registry, but no curriculum graph JSON has been added yet.";
  byId("terms").replaceChildren();
  byId("edge-layer").replaceChildren();
}

function getProgramTitle(program) {
  const base = `${program.curriculum} ${program.degreeType}`.trim();
  if (state.programEntry?.name && state.programEntry.name !== base && (!program.degreePlan || program.degreePlan === program.curriculum)) {
    return state.programEntry.name;
  }
  if (!program.degreePlan || program.degreePlan === program.curriculum) return base;
  return `${base} - ${program.degreePlan}`;
}

function renderMetrics(program) {
  const metrics = program.metrics;
  const rows = [
    ["Credits", metrics.totalCredits],
    ["Courses", metrics.courseCount],
    ["Terms", metrics.termCount],
    ["Complexity", metrics.curricularComplexity],
    ["Blocking", metrics.blockingFactor],
    ["Delay", metrics.delayFactor],
    ["Max term", `${metrics.maxCredits} cr, term ${metrics.maxCreditsTerm}`],
    ["Avg term", metrics.averageCredits],
  ];

  byId("metric-grid").replaceChildren(
    ...rows.map(([label, value]) => {
      const item = document.createElement("div");
      item.className = "metric";
      item.innerHTML = `<strong>${formatMetric(value)}</strong><span>${label}</span>`;
      return item;
    }),
  );
}

function renderLongestPath(program) {
  const courses = new Map(program.courses.map((course) => [course.id, course]));
  byId("longest-path").replaceChildren(
    ...program.longestPath.map((courseId) => {
      const item = document.createElement("li");
      const course = courses.get(courseId);
      item.textContent = course ? courseLabel(course) : courseId;
      return item;
    }),
  );
}

function renderTerms(program) {
  const terms = byId("terms");
  const coursesByTerm = groupBy(program.courses, (course) => course.term);
  const longest = new Set(program.longestPath);
  const termCount = Math.max(...program.courses.map((course) => course.term));

  terms.replaceChildren();

  for (let term = 1; term <= termCount; term += 1) {
    const termCourses = coursesByTerm.get(term) || [];
    const column = document.createElement("section");
    column.className = "term";
    column.dataset.term = term;

    const heading = document.createElement("div");
    heading.className = "term-heading";
    heading.textContent = termNames[term - 1] || `Term ${term}`;
    column.append(heading);

    termCourses.forEach((course, index) => {
      const button = document.createElement("button");
      button.className = [
        "course",
        course.strictCorequisites.length ? "has-strict" : "",
        longest.has(course.id) ? "is-longest" : "",
        isHighDfw(course) && state.options.nodeOutlineColor === "highDfwRed" ? "outline-high-dfw" : "",
        getNodeThicknessClass(course),
        getAvailabilityClass(course),
        isCourseUnavailableInTerm(course) ? "is-unavailable" : "",
      ].filter(Boolean).join(" ");
      button.type = "button";
      button.dataset.courseId = course.id;
      button.style.top = `${92 + index * 92}px`;
      button.innerHTML = `
        <span class="course-icons">${renderCourseIcons(course)}</span>
        <span class="credit-shape">${formatNodeValue(course)}</span>
        <span class="course-code">${courseLabel(course)}</span>
      `;
      button.addEventListener("click", () => selectCourse(course.id));
      button.addEventListener("pointerenter", () => setHoveredCourse(course.id));
      button.addEventListener("pointerleave", clearHoveredCourse);
      button.addEventListener("mouseover", (event) => {
        if (!button.contains(event.relatedTarget)) setHoveredCourse(course.id);
      });
      button.addEventListener("mouseout", (event) => {
        if (!button.contains(event.relatedTarget)) clearHoveredCourse();
      });
      button.addEventListener("mouseenter", () => setHoveredCourse(course.id));
      button.addEventListener("focus", () => setHoveredCourse(course.id));
      button.addEventListener("mouseleave", clearHoveredCourse);
      button.addEventListener("blur", clearHoveredCourse);
      column.append(button);
    });

    const summary = document.createElement("div");
    summary.className = "term-summary";
    const credits = termCourses.reduce((sum, course) => sum + course.credits, 0);
    const complexityValues = termCourses.map((course) => calculateCourseComplexity(course)).filter(Number.isFinite);
    const complexity = complexityValues.reduce((sum, value) => sum + value, 0);
    const complexityText = complexityValues.length ? complexity.toFixed(2) : "--";
    summary.innerHTML = `<span>Credits: ${credits}</span><span>Complex.: ${complexityText}</span>`;
    column.append(summary);
    terms.append(column);
  }
}

function selectCourse(courseId) {
  state.selectedCourseId = courseId;
  document.querySelectorAll(".course").forEach((node) => {
    node.classList.toggle("is-selected", node.dataset.courseId === courseId);
  });
  setHoveredCourse(courseId);
  renderCourseDetails(courseId);
  showCoursePopover(courseId);
}

function clearCourseSelection() {
  state.selectedCourseId = null;
  document.querySelectorAll(".course").forEach((node) => {
    node.classList.remove("is-selected");
  });
  hideCoursePopover();
}

function setHoveredCourse(courseId) {
  state.hoveredCourseId = courseId;
  applyPathFocus(courseId);
}

function clearHoveredCourse() {
  state.hoveredCourseId = null;
  applyPathFocus(null);
}

function applyPathFocus(courseId) {
  const viewport = byId("graph-viewport");
  const focus = courseId ? buildFocusSets(state.program, courseId) : null;

  viewport.classList.toggle("is-path-focused", Boolean(courseId));

  document.querySelectorAll(".course").forEach((node) => {
    const id = node.dataset.courseId;
    node.classList.toggle("is-hover-target", id === courseId);
    node.classList.toggle("is-in-path", Boolean(focus?.courses.has(id)));
    node.classList.toggle("is-direct-prereq", Boolean(focus?.directPrerequisites.has(id)));
    node.classList.toggle("is-all-prereq", Boolean(focus?.allPrerequisites.has(id)));
    node.classList.toggle("is-direct-blocked", Boolean(focus?.directBlocked.has(id)));
    node.classList.toggle("is-all-blocked", Boolean(focus?.allBlocked.has(id)));
  });

  document.querySelectorAll(".edge").forEach((edge) => {
    const key = `${edge.dataset.from}-${edge.dataset.to}`;
    const edgeFocus = focus?.edges.get(key);
    edge.classList.toggle("is-in-path", Boolean(edgeFocus));
    edge.classList.toggle("is-direct-prereq", edgeFocus === "direct-prereq");
    edge.classList.toggle("is-all-prereq", edgeFocus === "all-prereq");
    edge.classList.toggle("is-direct-blocked", edgeFocus === "direct-blocked");
    edge.classList.toggle("is-all-blocked", edgeFocus === "all-blocked");
  });
}

function renderCourseDetails(courseId) {
  const details = byId("course-details");
  if (!courseId) {
    details.textContent = "Select a course node to inspect prerequisites and metrics.";
    return;
  }

  const courses = new Map(state.program.courses.map((course) => [course.id, course]));
  const course = courses.get(courseId);
  const refs = (ids) => ids.map((id) => courseLabel(courses.get(id))).join(", ") || "None";

  details.innerHTML = `
    <p><strong>${courseLabel(course)}</strong><br>${course.name}</p>
    <p>Credits: ${course.credits}<br>Term: ${course.term}<br>DFW rate: ${formatPercent(course.dfwRate)}<br>Waitlist: ${formatMetric(course.waitlistLength)}<br>Terms offered per year: ${formatMetric(getTermsOfferedPerYear(course))}</p>
    <p>Delay: ${formatMetric(course.delay)}<br>Blocking: ${formatMetric(course.blocking)}<br>Complexity: ${formatMetric(calculateCourseComplexity(course))}</p>
    <p><strong>Prerequisites:</strong><br>${refs(course.prerequisites)}</p>
    <p><strong>Corequisites:</strong><br>${refs(course.corequisites)}</p>
    <p><strong>Strict corequisites:</strong><br>${refs(course.strictCorequisites)}</p>
    <p><strong>Equity gaps:</strong><br>${formatEquityGaps(course)}</p>
  `;
}

function showCoursePopover(courseId) {
  const popover = byId("course-popover");
  const course = state.program.courses.find((item) => item.id === courseId);
  if (!course) return;

  popover.innerHTML = renderCoursePopover(course);
  popover.hidden = false;
  positionCoursePopover(courseId);
}

function hideCoursePopover() {
  const popover = byId("course-popover");
  popover.hidden = true;
}

function positionCoursePopover(courseId) {
  const viewport = byId("graph-viewport");
  const popover = byId("course-popover");
  const node = document.querySelector(`[data-course-id="${courseId}"]`);
  if (!node || popover.hidden) return;

  const viewportRect = viewport.getBoundingClientRect();
  const nodeRect = node.getBoundingClientRect();
  const popoverWidth = popover.offsetWidth || 260;
  const popoverHeight = popover.offsetHeight || 300;
  const gap = 14;

  let left = nodeRect.left - viewportRect.left + viewport.scrollLeft - popoverWidth / 2 + nodeRect.width / 2;
  let top = nodeRect.top - viewportRect.top + viewport.scrollTop - popoverHeight - gap;

  if (top < viewport.scrollTop + 12) {
    top = nodeRect.bottom - viewportRect.top + viewport.scrollTop + gap;
    popover.dataset.placement = "bottom";
  } else {
    popover.dataset.placement = "top";
  }

  left = Math.max(viewport.scrollLeft + 12, Math.min(left, viewport.scrollLeft + viewport.clientWidth - popoverWidth - 12));
  popover.style.left = `${left}px`;
  popover.style.top = `${top}px`;
}

function renderCoursePopover(course) {
  const prerequisites = renderRequisiteRows(course.prerequisites);
  const corequisites = renderRequisiteRows(course.corequisites);
  const strictCorequisites = renderRequisiteRows(course.strictCorequisites);
  const offered = formatOffered(course);

  return `
    <h4>${escapeHtml(courseLabel(course))}</h4>
    <p class="course-popover-title">${escapeHtml(course.name)}</p>
    <dl>
      <div><dt>Units</dt><dd>${formatMetric(course.credits)}</dd></div>
      <div><dt>Complexity</dt><dd>${formatMetric(calculateCourseComplexity(course))}</dd></div>
      <div><dt>Centrality</dt><dd>${formatMetric(course.centrality)}</dd></div>
      <div><dt>Blocking factor</dt><dd>${formatMetric(course.blocking)}</dd></div>
      <div><dt>Delay factor</dt><dd>${formatMetric(course.delay)}</dd></div>
      <div><dt>DFW rate</dt><dd>${formatPercent(course.dfwRate)}</dd></div>
      <div><dt>Equity gaps</dt><dd>${escapeHtml(formatEquityGaps(course))}</dd></div>
      <div><dt>Offered</dt><dd>${escapeHtml(offered)}</dd></div>
      <div><dt>Avg. waitlist</dt><dd>${formatMetric(course.waitlistLength)}</dd></div>
    </dl>
    ${prerequisites ? `<h5>Requisites</h5><ul>${prerequisites}</ul>` : ""}
    ${corequisites ? `<h5>Corequisites</h5><ul>${corequisites}</ul>` : ""}
    ${strictCorequisites ? `<h5>Strict Corequisites</h5><ul>${strictCorequisites}</ul>` : ""}
  `;
}

function renderRequisiteRows(ids) {
  if (!ids.length) return "";
  const courses = new Map(state.program.courses.map((course) => [course.id, course]));
  return ids.map((id) => {
    const course = courses.get(id);
    const dfw = course?.dfwRate === null || course?.dfwRate === undefined ? "" : `<span>${formatPercent(course.dfwRate)} DFW</span>`;
    return `<li><span>${escapeHtml(courseLabel(course) || id)}</span>${dfw}</li>`;
  }).join("");
}

function drawEdges() {
  const program = state.program;
  if (!program) return;

  const viewport = byId("graph-viewport");
  const svg = byId("edge-layer");
  const viewportBox = viewport.getBoundingClientRect();
  const width = Math.max(viewport.scrollWidth, viewport.clientWidth);
  const height = Math.max(viewport.scrollHeight, viewport.clientHeight);
  const longestEdges = new Set(
    program.longestPath.slice(0, -1).map((from, index) => `${from}-${program.longestPath[index + 1]}`),
  );
  const courseById = new Map(program.courses.map((course) => [course.id, course]));
  const redundantEdges = findRedundantPrerequisites(program.courses);

  svg.setAttribute("width", width);
  svg.setAttribute("height", height);
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.replaceChildren(makeArrowDefs());

  program.courses.forEach((course) => {
    [
      ["prereq", course.prerequisites],
      ["coreq", course.corequisites],
      ["strict", course.strictCorequisites],
    ].forEach(([kind, sources]) => {
      sources.forEach((sourceId) => {
        const from = document.querySelector(`[data-course-id="${sourceId}"] .credit-shape`);
        const to = document.querySelector(`[data-course-id="${course.id}"] .credit-shape`);
        if (!from || !to) return;

        const fromBox = from.getBoundingClientRect();
        const toBox = to.getBoundingClientRect();
        const start = {
          x: fromBox.left - viewportBox.left + viewport.scrollLeft + fromBox.width / 2,
          y: fromBox.top - viewportBox.top + viewport.scrollTop + fromBox.height / 2,
        };
        const end = {
          x: toBox.left - viewportBox.left + viewport.scrollLeft + toBox.width / 2,
          y: toBox.top - viewportBox.top + viewport.scrollTop + toBox.height / 2,
        };
        const edge = document.createElementNS("http://www.w3.org/2000/svg", "path");
        const isLongest = kind === "prereq" && longestEdges.has(`${sourceId}-${course.id}`);
        const sourceCourse = courseById.get(sourceId);
        const edgeClasses = [
          "edge",
          kind,
          isLongest ? "longest" : "",
          kind === "prereq" && redundantEdges.has(`${sourceId}-${course.id}`) ? getRedundantClass() : "",
          kind === "prereq" && isHighDfw(sourceCourse) && state.options.lineColor === "highDfwRed" ? "line-high-dfw" : "",
          kind === "prereq" && isHighDfw(sourceCourse) && state.options.linePattern === "highDfwDashed" ? "line-high-dfw-dashed" : "",
          kind === "prereq" ? getLineThicknessClass(sourceCourse) : "",
        ].filter(Boolean).join(" ");
        edge.setAttribute("class", edgeClasses);
        edge.dataset.from = sourceId;
        edge.dataset.to = course.id;
        edge.dataset.kind = kind;
        edge.setAttribute("d", makeCurve(start, end));
        edge.setAttribute("marker-end", `url(#arrow-${isLongest ? "longest" : kind})`);
        svg.append(edge);
      });
    });
  });

  applyPathFocus(state.hoveredCourseId);
}

function makeCurve(start, end) {
  const distance = Math.max(50, Math.abs(end.x - start.x) * 0.48);
  const controlA = `${start.x + distance},${start.y}`;
  const controlB = `${end.x - distance},${end.y}`;
  return `M ${start.x} ${start.y} C ${controlA} ${controlB} ${end.x} ${end.y}`;
}

function makeArrowDefs() {
  const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
  [
    ["prereq", "#ef4545"],
    ["coreq", "#617088"],
    ["strict", "#2f6dbe"],
    ["longest", "#315eea"],
  ].forEach(([id, color]) => {
    const marker = document.createElementNS("http://www.w3.org/2000/svg", "marker");
    marker.setAttribute("id", `arrow-${id}`);
    marker.setAttribute("viewBox", "0 0 10 10");
    marker.setAttribute("refX", "8");
    marker.setAttribute("refY", "5");
    marker.setAttribute("markerWidth", "5");
    marker.setAttribute("markerHeight", "5");
    marker.setAttribute("orient", "auto-start-reverse");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M 0 0 L 10 5 L 0 10 z");
    path.setAttribute("fill", color);
    marker.append(path);
    defs.append(marker);
  });
  return defs;
}

function groupBy(items, getKey) {
  return items.reduce((map, item) => {
    const key = getKey(item);
    map.set(key, [...(map.get(key) || []), item]);
    return map;
  }, new Map());
}

function buildFocusSets(program, courseId) {
  const incoming = new Map();
  const outgoing = new Map();

  program.courses.forEach((course) => {
    const sourceIds = [
      ...course.prerequisites,
      ...course.corequisites,
      ...course.strictCorequisites,
    ];

    sourceIds.forEach((sourceId) => {
      if (!incoming.has(course.id)) incoming.set(course.id, []);
      if (!outgoing.has(sourceId)) outgoing.set(sourceId, []);
      incoming.get(course.id).push(sourceId);
      outgoing.get(sourceId).push(course.id);
    });
  });

  const directPrerequisites = new Set(incoming.get(courseId) || []);
  const directBlocked = new Set(outgoing.get(courseId) || []);
  const allPrerequisites = walkGraph(courseId, incoming);
  const allBlocked = walkGraph(courseId, outgoing);
  const courses = new Set([courseId, ...allPrerequisites, ...allBlocked]);
  const edges = new Map();

  courses.forEach((id) => {
    (incoming.get(id) || []).forEach((sourceId) => {
      if (!courses.has(sourceId)) return;
      const key = `${sourceId}-${id}`;
      if (id === courseId && directPrerequisites.has(sourceId)) {
        edges.set(key, "direct-prereq");
      } else if (allPrerequisites.has(id) && allPrerequisites.has(sourceId)) {
        edges.set(key, "all-prereq");
      } else if (directBlocked.has(id) && sourceId === courseId) {
        edges.set(key, "direct-blocked");
      } else if (allBlocked.has(id) && allBlocked.has(sourceId)) {
        edges.set(key, "all-blocked");
      }
    });
    (outgoing.get(id) || []).forEach((targetId) => {
      if (!courses.has(targetId)) return;
      const key = `${id}-${targetId}`;
      if (id === courseId && directBlocked.has(targetId)) {
        edges.set(key, "direct-blocked");
      } else if (allBlocked.has(id) && allBlocked.has(targetId)) {
        edges.set(key, "all-blocked");
      } else if (targetId === courseId && directPrerequisites.has(id)) {
        edges.set(key, "direct-prereq");
      } else if (allPrerequisites.has(id) && allPrerequisites.has(targetId)) {
        edges.set(key, "all-prereq");
      }
    });
  });

  return {
    courses,
    edges,
    directPrerequisites,
    allPrerequisites,
    directBlocked,
    allBlocked,
  };
}

function walkGraph(startId, adjacency) {
  const visited = new Set();
  const stack = [...(adjacency.get(startId) || [])];

  while (stack.length) {
    const id = stack.pop();
    if (visited.has(id)) continue;
    visited.add(id);
    stack.push(...(adjacency.get(id) || []));
  }

  return visited;
}

function formatNodeValue(course) {
  const mode = state.options.courseNumberMode;
  if (mode === "complexity") return formatMetric(calculateCourseComplexity(course));
  if (mode === "dfwRate") return course.dfwRate === null || course.dfwRate === undefined ? "--" : Math.round(course.dfwRate * 100);
  if (mode === "waitlistLength") return formatMetric(course.waitlistLength);
  return course.credits;
}

function calculateCourseComplexity(course) {
  const complexity = Number(course.complexity);
  const blocking = Number(course.blocking);
  const dfwRate = Number(course.dfwRate);
  const hasDfw = Number.isFinite(dfwRate);

  if (state.options.complexityFormula === "complexityTimesDfw") {
    return Number.isFinite(complexity) && hasDfw ? complexity * dfwRate : complexity;
  }

  if (state.options.complexityFormula === "complexityTimesDfwPlusOne") {
    return Number.isFinite(complexity) && hasDfw ? complexity * (dfwRate + 1) : complexity;
  }

  if (state.options.complexityFormula === "blockingTimesDfwPlusOne") {
    return Number.isFinite(blocking) && hasDfw ? blocking * (dfwRate + 1) : blocking;
  }

  return complexity;
}

function renderCourseIcons(course) {
  const icons = [];
  if (state.options.showWaitlistIcon && hasLongWaitlist(course)) {
    icons.push('<span class="course-icon waitlist" title="Long waitlist">WL</span>');
  }
  if (shouldShowEquityIcon(course)) {
    icons.push('<span class="course-icon equity" title="Equity gap">!</span>');
  }
  return icons.join("");
}

function hasLongWaitlist(course) {
  return Number(course.waitlistLength || 0) >= state.options.waitlistThreshold;
}

function shouldShowEquityIcon(course) {
  const gaps = course.equityGaps || {};
  return Boolean(
    (state.options.showFirstGenEquityIcon && gaps.firstGen) ||
    (state.options.showGenderEquityIcon && gaps.gender) ||
    (state.options.showMajorEquityIcon && gaps.major) ||
    (state.options.showUrmEquityIcon && gaps.urm) ||
    (state.options.showTransferEquityIcon && gaps.transfer),
  );
}

function formatEquityGaps(course) {
  const gaps = course.equityGaps || {};
  const labels = [
    ["firstGen", "first-gen"],
    ["gender", "gender"],
    ["major", "major"],
    ["urm", "URM"],
    ["transfer", "transfer"],
  ].filter(([key]) => gaps[key]).map(([, label]) => label);
  return labels.length ? labels.join(", ") : "None";
}

function isHighDfw(course) {
  if (!course || course.dfwRate === null || course.dfwRate === undefined) return false;
  const number = Number.parseInt(course.number, 10);
  const threshold = number >= 300 ? state.options.upperDivisionDfwThreshold : state.options.lowDivisionDfwThreshold;
  return course.dfwRate * 100 >= threshold;
}

function getNodeThicknessClass(course) {
  const option = state.options.nodeOutlineThickness;
  if (option === "highDfwThicker" && isHighDfw(course)) return "node-thick";
  if (option === "flagHighDfwThick" && isHighDfw(course)) return "node-thick";
  if (option === "highDfwThinner" && isHighDfw(course)) return "node-thin";
  if (option === "moreUnitsThicker" && Number(course.credits) >= 4) return "node-thick";
  if (option === "longerWaitlistThicker" && hasLongWaitlist(course)) return "node-thick";
  return "";
}

function getLineThicknessClass(course) {
  const option = state.options.lineThickness;
  if (option === "highDfwThicker" && isHighDfw(course)) return "line-thick";
  if (option === "flagHighDfwThick" && isHighDfw(course)) return "line-thick";
  if (option === "highDfwThinner" && isHighDfw(course)) return "line-thin";
  if (option === "moreUnitsThicker" && Number(course?.credits) >= 4) return "line-thick";
  if (option === "longerWaitlistThicker" && hasLongWaitlist(course || {})) return "line-thick";
  return "";
}

function getAvailabilityClass(course) {
  if (state.options.nodeShape !== "termsOffered") return "";
  const terms = getTermsOfferedPerYear(course);
  if (terms === null || terms === undefined) return "";
  if (terms <= 1) return "offered-1";
  if (terms === 2) return "offered-2";
  if (terms >= 3) return "offered-3";
  return "";
}

function getTermsOfferedPerYear(course) {
  if (Number.isFinite(course.termsOfferedPerYear)) return course.termsOfferedPerYear;
  if (course.availability && Number.isFinite(course.availability.termsPerYear)) return course.availability.termsPerYear;
  if (Array.isArray(course.offeredTerms)) return new Set(course.offeredTerms).size;
  return null;
}

function isCourseUnavailableInTerm(course) {
  if (!state.options.highlightUnavailableTerms || !Array.isArray(course.offeredTerms) || course.offeredTerms.length === 0) {
    return false;
  }
  return !course.offeredTerms.map(Number).includes(Number(course.term));
}

function formatOffered(course) {
  const terms = getTermsOfferedPerYear(course);
  if (terms === null || terms === undefined) return "Unknown";
  if (terms >= 3) return "Regular year (no summer)";
  if (terms === 2) return "Twice a year";
  if (terms === 1) return "Once a year";
  return "Not scheduled";
}

function getRedundantClass() {
  if (state.options.redundantRequisites === "hidden") return "redundant hidden";
  if (state.options.redundantRequisites === "normal") return "redundant normal";
  return "redundant dashed";
}

function findRedundantPrerequisites(courses) {
  const directEdges = new Set();
  const outgoing = new Map();

  courses.forEach((course) => {
    course.prerequisites.forEach((sourceId) => {
      directEdges.add(`${sourceId}-${course.id}`);
      if (!outgoing.has(sourceId)) outgoing.set(sourceId, []);
      outgoing.get(sourceId).push(course.id);
    });
  });

  const redundant = new Set();
  directEdges.forEach((edgeKey) => {
    const [sourceId, targetId] = edgeKey.split("-");
    if (hasAlternatePath(sourceId, targetId, outgoing, edgeKey)) {
      redundant.add(edgeKey);
    }
  });

  return redundant;
}

function hasAlternatePath(sourceId, targetId, outgoing, ignoredEdge) {
  const visited = new Set();
  const stack = [...(outgoing.get(sourceId) || []).filter((id) => `${sourceId}-${id}` !== ignoredEdge)];

  while (stack.length) {
    const id = stack.pop();
    if (id === targetId) return true;
    if (visited.has(id)) continue;
    visited.add(id);
    stack.push(...(outgoing.get(id) || []));
  }

  return false;
}

function courseLabel(course) {
  return course ? `${course.prefix} ${course.number}` : "";
}

function formatMetric(value) {
  return value === null || value === undefined ? "--" : value;
}

function formatPercent(value) {
  return value === null || value === undefined ? "--" : `${Math.round(value * 100)}%`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function debounce(callback, wait) {
  let timeout;
  return (...args) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => callback(...args), wait);
  };
}

init().catch((error) => {
  document.body.innerHTML = `<pre class="fatal-error">${error.message}</pre>`;
});
