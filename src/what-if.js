// What-if plan: an arrangement is a list of terms, each a list of course ids in order. It lives beside the program and
// never writes to it, so the published plan and its metrics stay as they are in the data file.
const whatIf = (() => {
  function published(courses) {
    const termCount = Math.max(0, ...courses.map((course) => course.term));
    const terms = Array.from({ length: termCount }, () => []);
    courses.forEach((course) => terms[course.term - 1].push(course.id));
    return terms;
  }

  // Moves a course to a term (0-based) and position. Returns a new arrangement; out-of-range targets are clamped.
  function move(arrangement, courseId, term, index) {
    const next = arrangement.map((ids) => ids.filter((id) => id !== courseId));
    const target = next[Math.min(next.length - 1, Math.max(0, term))];
    target.splice(Math.min(target.length, Math.max(0, index)), 0, courseId);
    return next;
  }

  function find(arrangement, courseId) {
    const term = arrangement.findIndex((ids) => ids.includes(courseId));
    return { term, index: term < 0 ? -1 : arrangement[term].indexOf(courseId) };
  }

  function same(a, b) {
    return a.length === b.length && a.every((ids, term) => ids.length === b[term].length && ids.every((id, index) => id === b[term][index]));
  }

  // Copies of the courses that carry the term they have in the arrangement.
  function applyTerms(courses, arrangement) {
    const terms = new Map(arrangement.flatMap((ids, term) => ids.map((id) => [id, term + 1])));
    return courses.map((course) => ({ ...course, term: terms.get(course.id) ?? course.term }));
  }

  // Courses that sit in the same term as one of their prerequisites, or before it.
  function outOfOrder(courses) {
    const terms = new Map(courses.map((course) => [course.id, course.term]));
    return new Set(courses.filter((course) => course.prerequisites.some((id) => terms.has(id) && terms.get(id) >= course.term)).map((course) => course.id));
  }

  // Largest value first; courses without a value go last; ties keep their order. No key: the order of the plan.
  function sortIds(ids, value) {
    if (!value) return [...ids];
    const known = (id) => value(id) !== null && value(id) !== undefined && Number.isFinite(Number(value(id)));
    return [...ids].sort((a, b) => (known(b) - known(a)) || (known(a) ? Number(value(b)) - Number(value(a)) : 0));
  }

  return { published, move, find, same, applyTerms, outOfOrder, sortIds };
})();

if (typeof module !== "undefined") module.exports = whatIf;
