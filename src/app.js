const state = {
  programs: [],
  program: null,
  programEntry: null,
  selectedProgramPath: null,
  selectedCourseId: null,
  hoveredCourseId: null,
  arrangement: null,
  history: [],
  drag: null,
  options: {
    courseSort: "plan",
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

const COURSE_TOP = 92;
const COURSE_STEP = 92;
const FLIP_MS = 300;

const byId = (id) => document.getElementById(id);

async function init() {
  const programs = await fetchJson("data/programs.json");
  state.programs = programs.map(normalizeProgramRegistryEntry);
  initOptions();
  initProgramFilters();
  initPlanBar();
  motion.initPress();
  motion.spotlight(byId("metric-grid"));
  renderLandingState();
  window.addEventListener("resize", debounce(() => {
    drawEdges();
    syncYearNav();
  }, 100));
  byId("graph-viewport").addEventListener("scroll", debounce(() => {
    if (state.selectedCourseId) positionCoursePopover(state.selectedCourseId);
  }, 50));
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (state.drag) endDrag(false);
    hideCoursePopover();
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
  byId("plan-bar").hidden = true;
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
        glideTerms();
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
  state.arrangement = whatIf.published(state.program.courses);
  state.history = [];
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
  byId("graph-viewport").scrollLeft = 0;
  renderTerms(program);
  renderCourseDetails(null);
  renderPlanBar();
  requestAnimationFrame(drawEdges);
}

function renderNoProgramState() {
  state.program = null;
  byId("plan-bar").hidden = true;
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

  const grid = byId("metric-grid");
  const previous = new Map([...grid.querySelectorAll("strong")].map((node) => [node.dataset.metric, motion.current(node)]));
  grid.replaceChildren(
    ...rows.map(([label, value]) => {
      const item = document.createElement("div");
      item.className = "metric";
      item.innerHTML = `<strong>${formatMetric(value)}</strong><span>${label}</span>`;
      const figure = item.querySelector("strong");
      figure.dataset.metric = label;
      if (typeof value === "number") motion.countTo(figure, String(value), previous.get(label) || 0);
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
  const planned = plannedCourses();
  const courseById = new Map(planned.map((course) => [course.id, course]));
  const outOfOrder = whatIf.outOfOrder(planned);
  const layout = visibleLayout();
  const longest = new Set(program.longestPath);
  const termCount = layout.length;
  const previous = new Map([...terms.querySelectorAll("[data-total]")].map((node) => [node.dataset.total, motion.current(node)]));

  terms.replaceChildren();

  for (let term = 1; term <= termCount; term += 1) {
    const termCourses = layout[term - 1].map((id) => courseById.get(id));
    const column = document.createElement("section");
    column.className = "term";
    column.dataset.term = term;
    column.style.minHeight = `${Math.max(760, COURSE_TOP + termCourses.length * COURSE_STEP + 60)}px`;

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
        outOfOrder.has(course.id) ? "is-out-of-order" : "",
      ].filter(Boolean).join(" ");
      button.type = "button";
      button.dataset.courseId = course.id;
      button.style.top = `${COURSE_TOP + index * COURSE_STEP}px`;
      button.setAttribute("aria-keyshortcuts", "Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown");
      button.innerHTML = `
        <span class="course-icons">${renderCourseIcons(course)}${outOfOrder.has(course.id) ? '<span class="course-icon order" title="A prerequisite is not in an earlier term">PR</span>' : ""}</span>
        <span class="credit-shape">${formatNodeValue(course)}</span>
        <span class="course-code">${courseLabel(course)}</span>
      `;
      button.addEventListener("click", () => selectCourse(course.id));
      button.addEventListener("pointerdown", (event) => armDrag(event, course.id));
      button.addEventListener("keydown", (event) => moveByKey(event, course.id));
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
    summary.innerHTML = `<span>Credits: <span data-total="credits-${term}">${credits}</span></span><span>Complex.: <span data-total="complexity-${term}">${complexityText}</span></span>`;
    summary.querySelectorAll("[data-total]").forEach((node) => {
      motion.countTo(node, node.textContent, previous.get(node.dataset.total) || 0);
    });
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
  if (state.drag && state.drag.id !== courseId) return;
  state.hoveredCourseId = courseId;
  applyPathFocus(courseId);
}

function clearHoveredCourse() {
  if (state.drag) return;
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

  const courses = new Map(plannedCourses().map((course) => [course.id, course]));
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

  // The same card grows on from where it is; another course starts its card from its own node.
  const resumed = !popover.hidden && popover.dataset.course === courseId;
  popover.dataset.course = courseId;
  popover.innerHTML = renderCoursePopover(course);
  popover.hidden = false;
  if (!resumed) {
    popover.style.transition = "none";
    popover.classList.remove("is-open");
  }
  positionCoursePopover(courseId);
  void popover.offsetWidth;
  popover.style.transition = "";
  popover.classList.add("is-open");
}

function hideCoursePopover() {
  const popover = byId("course-popover");
  popover.classList.remove("is-open");
  if (popover.hidden || !popover.getAnimations().length) {
    popover.hidden = true;
    return;
  }
  Promise.allSettled(popover.getAnimations().map((animation) => animation.finished)).then(() => {
    if (!popover.classList.contains("is-open") && !popover.getAnimations().length) popover.hidden = true;
  });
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
  // Grow out of the course node and collapse back into it.
  const originX = nodeRect.left - viewportRect.left + viewport.scrollLeft + nodeRect.width / 2 - left;
  const originY = nodeRect.top - viewportRect.top + viewport.scrollTop + 16 - top;
  popover.style.transformOrigin = `${originX}px ${originY}px`;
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

// ---------- what-if plan: move courses between terms without touching the program ----------
function plannedCourses() {
  return whatIf.applyTerms(state.program.courses, state.arrangement);
}

function visibleLayout(arrangement = state.arrangement) {
  const key = state.options.courseSort;
  if (key === "plan") return arrangement;
  const courseById = new Map(state.program.courses.map((course) => [course.id, course]));
  const value = (id) => key === "complexity" ? calculateCourseComplexity(courseById.get(id)) : courseById.get(id)[key];
  return arrangement.map((ids) => whatIf.sortIds(ids, value));
}

function courseNode(courseId) {
  return document.querySelector(`.course[data-course-id="${courseId}"]`);
}

// Renders the terms again and lets every course glide from where it is on screen to its new place, edges attached.
// `alongside` runs between the two measurements, for changes around the graph that belong to the same action.
function glideTerms(alongside) {
  const place = (node) => node.getBoundingClientRect();
  const before = new Map([...document.querySelectorAll(".course")].map((node) => [node.dataset.courseId, place(node)]));
  const focused = document.activeElement?.closest?.(".course")?.dataset.courseId;
  hideCoursePopover();
  renderTerms(state.program);
  alongside?.();
  if (focused) courseNode(focused)?.focus({ preventScroll: true });
  if (motion.reduced()) {
    drawEdges();
    return;
  }
  document.querySelectorAll(".course").forEach((node) => {
    const from = before.get(node.dataset.courseId);
    if (!from) return;
    const to = place(node);
    const x = from.left - to.left;
    const y = from.top - to.top;
    if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5) return;
    node.animate([{ translate: `${x}px ${y}px` }, { translate: "0px 0px" }], { duration: FLIP_MS, easing: "cubic-bezier(.2, .8, .2, 1)" });
  });
  followEdges(FLIP_MS + 60);
}

let followUntil = 0;
let following = false;
function followEdges(ms) {
  followUntil = Math.max(followUntil, performance.now() + ms);
  if (following) return;
  following = true;
  const step = () => {
    drawEdges();
    following = Boolean(state.drag) || performance.now() < followUntil;
    if (following) requestAnimationFrame(step);
  };
  step();
}

function termName(index) {
  return termNames[index] || `Term ${index + 1}`;
}

function commitArrangement(next, courseId) {
  if (!whatIf.same(next, state.arrangement)) {
    state.history.push({ arrangement: state.arrangement, courseId });
    state.arrangement = next;
    const course = courseId && state.program.courses.find((item) => item.id === courseId);
    announcePlan(course ? `${courseLabel(course)} moved to ${termName(whatIf.find(next, courseId).term)}.` : "Published plan restored.");
  }
  glideTerms(renderPlanBar);
}

function undoMove() {
  const last = state.history.pop();
  if (!last) return;
  state.arrangement = last.arrangement;
  glideTerms(renderPlanBar);
  if (last.courseId) {
    const course = state.program.courses.find((item) => item.id === last.courseId);
    announcePlan(`${courseLabel(course)} is back in ${termName(whatIf.find(state.arrangement, last.courseId).term)}.`);
    revealTerm(whatIf.find(state.arrangement, last.courseId).term);
  } else {
    announcePlan("Your moves are back.");
  }
}

function moveByKey(event, courseId) {
  if (!event.altKey || !event.key.startsWith("Arrow") || state.drag) return;
  event.preventDefault();
  const layout = visibleLayout();
  const { term, index } = whatIf.find(layout, courseId);
  const target = {
    ArrowLeft: [term - 1, index],
    ArrowRight: [term + 1, index],
    ArrowUp: [term, index - 1],
    ArrowDown: [term, index + 1],
  }[event.key];
  if (!target || target[0] < 0 || target[0] >= layout.length) return;
  const next = whatIf.move(state.arrangement, courseId, target[0], target[1]);
  if (whatIf.same(next, state.arrangement)) return;
  if (target[0] === term && state.options.courseSort !== "plan") {
    announcePlan("Courses are sorted. Choose Plan order to arrange them inside a term.");
    return;
  }
  commitArrangement(next, courseId);
  revealTerm(target[0]);
}

function revealTerm(index) {
  const viewport = byId("graph-viewport");
  const column = document.querySelector(`.term[data-term="${index + 1}"]`);
  if (!column) return;
  const left = column.offsetLeft;
  const right = left + column.offsetWidth;
  const target = left < viewport.scrollLeft ? left : right > viewport.scrollLeft + viewport.clientWidth ? right - viewport.clientWidth : null;
  if (target !== null) viewport.scrollTo({ left: target, behavior: motion.reduced() ? "auto" : "smooth" });
}

// A mouse drags after a few pixels; a finger holds first, so scrolling the plan still works.
function armDrag(event, courseId) {
  if (event.button !== 0 || state.drag) return;
  const touch = event.pointerType === "touch";
  const start = { x: event.clientX, y: event.clientY };
  const last = { ...start };
  const pointerId = event.pointerId;
  const listeners = new AbortController();
  const { signal } = listeners;
  const begin = () => {
    clearTimeout(hold);
    startDrag(courseId, start, listeners);
    dragTo(last.x, last.y);
  };
  const hold = touch ? setTimeout(begin, 280) : 0;
  const disarm = () => {
    clearTimeout(hold);
    listeners.abort();
  };
  window.addEventListener("pointermove", (move) => {
    if (move.pointerId !== pointerId) return;
    last.x = move.clientX;
    last.y = move.clientY;
    if (state.drag) dragTo(last.x, last.y);
    else if (Math.hypot(last.x - start.x, last.y - start.y) > (touch ? 8 : 5)) {
      if (touch) disarm();
      else begin();
    }
  }, { signal });
  window.addEventListener("pointerup", (up) => {
    if (up.pointerId !== pointerId) return;
    if (state.drag) endDrag(true);
    else disarm();
  }, { signal });
  window.addEventListener("pointercancel", () => {
    if (state.drag) endDrag(false);
    else disarm();
  }, { signal });
  window.addEventListener("touchmove", (move) => { if (state.drag) move.preventDefault(); }, { signal, passive: false });
  window.addEventListener("contextmenu", (menu) => { if (state.drag) menu.preventDefault(); }, { signal });
}

function startDrag(courseId, start, listeners) {
  const viewport = byId("graph-viewport");
  const node = courseNode(courseId);
  hideCoursePopover();
  // Courses still gliding from the last move go on from where they are.
  document.querySelectorAll(".course").forEach((item) => {
    const glide = item.getAnimations().filter((animation) => !(animation instanceof CSSTransition));
    if (!glide.length) return;
    const now = getComputedStyle(item).translate;
    glide.forEach((animation) => animation.cancel());
    if (item === node) {
      const [x, y] = now.split(" ").map(parseFloat);
      start = { x: start.x - (x || 0), y: start.y - (y || 0) };
      return;
    }
    item.style.transition = "none";
    item.style.translate = now;
    void item.offsetWidth;
    item.style.transition = "";
    item.style.translate = "";
  });
  state.drag = {
    id: courseId,
    node,
    start,
    listeners,
    scroll: { left: viewport.scrollLeft, top: viewport.scrollTop },
    pointer: { ...start },
    base: visibleLayout(),
    next: state.arrangement,
  };
  node.classList.add("is-dragging");
  document.body.classList.add("is-arranging");
  setHoveredCourse(courseId);
  followEdges(0);
  requestAnimationFrame(scrollWhileDragging);
}

function dragTo(x, y) {
  const drag = state.drag;
  const viewport = byId("graph-viewport");
  const terms = byId("terms").getBoundingClientRect();
  drag.pointer = { x, y };
  const column = drag.node.parentElement;
  const home = { left: column.offsetLeft + drag.node.offsetLeft, top: drag.node.offsetTop };
  const moved = {
    x: x - drag.start.x + viewport.scrollLeft - drag.scroll.left,
    y: y - drag.start.y + viewport.scrollTop - drag.scroll.top,
  };
  drag.node.style.translate = `${motion.clamp(moved.x, -home.left, terms.width - home.left - drag.node.offsetWidth)}px ${motion.clamp(moved.y, 40 - home.top, terms.height - home.top - drag.node.offsetHeight)}px`;

  const columns = [...document.querySelectorAll(".term")];
  const over = columns.findIndex((item) => x < item.getBoundingClientRect().right);
  const term = over < 0 ? columns.length - 1 : over;
  const middle = home.top + moved.y;
  drag.next = whatIf.move(state.arrangement, drag.id, term, Math.round((middle - COURSE_TOP) / COURSE_STEP));

  // Neighbours make room.
  const layout = visibleLayout(drag.next);
  columns.forEach((item, index) => item.classList.toggle("is-drop-target", index === term));
  layout.forEach((ids, termIndex) => ids.forEach((id, index) => {
    if (id === drag.id) return;
    const shift = (index - drag.base[termIndex].indexOf(id)) * COURSE_STEP;
    courseNode(id).style.translate = shift ? `0px ${shift}px` : "";
  }));
}

function scrollWhileDragging() {
  const drag = state.drag;
  if (!drag) return;
  const viewport = byId("graph-viewport");
  const box = viewport.getBoundingClientRect();
  const edge = 44;
  const speed = drag.pointer.x < box.left + edge ? -7 : drag.pointer.x > box.right - edge ? 7 : 0;
  const before = viewport.scrollLeft;
  if (speed) viewport.scrollLeft += speed;
  if (viewport.scrollLeft !== before) dragTo(drag.pointer.x, drag.pointer.y);
  requestAnimationFrame(scrollWhileDragging);
}

function endDrag(keep) {
  const { id, next, listeners } = state.drag;
  listeners.abort();
  state.drag = null;
  document.body.classList.remove("is-arranging");
  // The click that follows this release belongs to the drag.
  const swallow = (event) => event.stopPropagation();
  window.addEventListener("click", swallow, { capture: true, once: true });
  setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);
  commitArrangement(keep ? next : state.arrangement, id);
  if (!courseNode(id).matches(":focus, :hover")) clearHoveredCourse();
}

// ---------- plan bar: years, note, undo ----------
function initPlanBar() {
  byId("plan-undo").addEventListener("click", undoMove);
  byId("plan-reset").addEventListener("click", () => {
    commitArrangement(whatIf.published(state.program.courses), null);
    byId("plan-undo").focus();
  });
  motion.magnetic(byId("plan-undo"));
  document.addEventListener("keydown", (event) => {
    if (event.key.toLowerCase() !== "z" || !(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey) return;
    if (!state.program || state.drag || event.target.closest?.("input, select, textarea") || !state.history.length) return;
    event.preventDefault();
    undoMove();
  });
  byId("graph-viewport").addEventListener("scroll", syncYearNav, { passive: true });
  byId("year-nav").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const viewport = byId("graph-viewport");
    const years = byId("year-nav").children.length;
    const left = (viewport.scrollWidth - viewport.clientWidth) * Number(button.dataset.year) / (years - 1);
    viewport.scrollTo({ left, behavior: motion.reduced() ? "auto" : "smooth" });
  });
}

function announcePlan(text) {
  byId("plan-status").textContent = text;
}

function renderPlanBar() {
  const planned = plannedCourses();
  const published = whatIf.published(state.program.courses);
  const terms = new Map(state.program.courses.map((course) => [course.id, course.term]));
  const moved = planned.filter((course) => course.term !== terms.get(course.id)).length;
  const changed = !whatIf.same(published, state.arrangement);
  const blocked = whatIf.outOfOrder(planned).size;
  const note = byId("plan-note");
  if (changed) {
    const what = moved ? `${moved} ${moved === 1 ? "course" : "courses"} in another term.` : "Courses reordered.";
    const warning = blocked ? ` ${blocked} ${blocked === 1 ? "course comes" : "courses come"} before or with a prerequisite.` : "";
    note.textContent = `What-if plan: ${what}${warning} The program metrics are for the published plan.`;
  } else {
    note.textContent = matchMedia("(pointer: coarse)").matches
      ? "Hold a course, then drag it to another term to try a what-if plan."
      : "Drag a course to another term to try a what-if plan, or focus it and press Alt with an arrow key.";
  }
  byId("plan-reset").hidden = !changed;

  const last = state.history.at(-1);
  const undo = byId("plan-undo");
  const label = last ? `Undo ${last.courseId ? courseLabel(state.program.courses.find((course) => course.id === last.courseId)) : "reset"}` : "Undo";
  undo.setAttribute("aria-disabled", String(!last));
  undo.setAttribute("aria-label", label);
  undo.classList.toggle("is-wide", Boolean(last));
  if (!last) undo.style.translate = "";
  if (last) byId("plan-undo-text").textContent = label; // kept while the button narrows

  const years = Math.ceil(state.arrangement.length / 2);
  const nav = byId("year-nav");
  if (nav.children.length !== years) {
    nav.replaceChildren(...Array.from({ length: years }, (_, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.year = index;
      button.textContent = `Year ${index + 1}`;
      return button;
    }));
    nav.style.setProperty("--years", years);
  }
  byId("plan-bar").hidden = false;
  syncYearNav();
}

// One marker for the years. It is tied to the scroll position, so it moves with the plan and turns back with it.
function syncYearNav() {
  if (!state.program) return;
  const viewport = byId("graph-viewport");
  const nav = byId("year-nav");
  const room = viewport.scrollWidth - viewport.clientWidth;
  nav.hidden = room < 8 || nav.children.length < 2;
  if (nav.hidden) return;
  const position = motion.clamp(viewport.scrollLeft / room, 0, 1) * (nav.children.length - 1);
  nav.style.setProperty("--year", position.toFixed(3));
  [...nav.children].forEach((button, index) => {
    if (index === Math.round(position)) button.setAttribute("aria-current", "true");
    else button.removeAttribute("aria-current");
  });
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
