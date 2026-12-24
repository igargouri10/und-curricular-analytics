import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const whatIf = require("../src/what-if.js");
const motion = require("../src/motion.js");
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const plans = JSON.parse(read("data/programs.json")).filter((program) => program.path).map((program) => [program.path, JSON.parse(read(program.path))]);

test("the published arrangement holds every course once, in its own term, for every plan", () => {
  for (const [path, plan] of plans) {
    const arrangement = whatIf.published(plan.courses);
    assert.equal(arrangement.flat().length, plan.courses.length, path);
    for (const course of plan.courses) assert.equal(whatIf.find(arrangement, course.id).term, course.term - 1, path);
    assert.equal(whatIf.outOfOrder(plan.courses).size, 0, `${path} has a prerequisite out of order as published`);
  }
});

test("moving a course never changes the program or the arrangement it starts from", () => {
  const [, plan] = plans[0];
  const frozen = JSON.stringify(plan);
  const start = whatIf.published(plan.courses);
  const copy = JSON.stringify(start);
  const id = start[0][0];
  const next = whatIf.move(start, id, 2, 1);
  assert.deepEqual(whatIf.find(next, id), { term: 2, index: 1 });
  assert.equal(next.flat().length, start.flat().length);
  assert.equal(whatIf.applyTerms(plan.courses, next).find((course) => course.id === id).term, 3);
  assert.equal(JSON.stringify(start), copy);
  assert.equal(JSON.stringify(plan), frozen);
});

test("targets outside the plan are clamped", () => {
  const start = [["a", "b"], ["c"]];
  assert.deepEqual(whatIf.move(start, "a", 9, 9), [["b"], ["c", "a"]]);
  assert.deepEqual(whatIf.move(start, "c", -1, -1), [["c", "a", "b"], []]);
  assert.ok(whatIf.same(whatIf.move(start, "a", 0, 0), start));
  assert.ok(!whatIf.same(whatIf.move(start, "a", 0, 1), start));
});

test("a course in the same term as its prerequisite, or before it, is flagged", () => {
  const courses = [{ id: "a", term: 1, prerequisites: [] }, { id: "b", term: 2, prerequisites: ["a", "missing"] }];
  assert.equal(whatIf.outOfOrder(courses).size, 0);
  assert.deepEqual([...whatIf.outOfOrder(whatIf.applyTerms(courses, [["a", "b"], []]))], ["b"]);
});

test("sorting puts the largest first, unknown values last, and keeps ties in plan order", () => {
  const value = { a: 1, b: null, c: 3, d: 1, e: undefined };
  assert.deepEqual(whatIf.sortIds(["b", "a", "c", "d", "e"], (id) => value[id]), ["c", "a", "d", "b", "e"]);
  assert.deepEqual(whatIf.sortIds(["b", "a"], null), ["b", "a"]);
});

test("counted figures end on the exact value", () => {
  assert.equal(motion.valueAt(3, 15.125, 1), 15.125);
  assert.equal(motion.valueAt(3, 15.125, 0), 3);
  assert.equal(motion.decimals(15.125), 3);
  assert.equal(motion.decimals(121), 0);
});
