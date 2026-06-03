import assert from "node:assert/strict";
import test from "node:test";
import {
  analyzeSubmissions,
  buildMissingCsv,
  parseCsv,
  rowsToObjects,
} from "../src/checker.js";

test("parseCsv handles quoted commas and rows", () => {
  const rows = parseCsv('番号,氏名\n1,"田中, 太郎"\n2,佐藤 花子\n');
  assert.deepEqual(rows, [
    ["番号", "氏名"],
    ["1", "田中, 太郎"],
    ["2", "佐藤 花子"],
  ]);
});

test("analyzeSubmissions finds missing, outside roster, and duplicates", () => {
  const roster = rowsToObjects(parseCsv("出席番号,氏名\n1,青木\n2,石田\n3,上原\n"));
  const submissions = rowsToObjects(parseCsv("出席番号,氏名\n1,青木\n1,青木\n4,佐藤\n"));

  const result = analyzeSubmissions({
    rosterRecords: roster.records,
    submissionRecords: submissions.records,
    rosterIdField: "出席番号",
    rosterNameField: "氏名",
    submissionIdField: "出席番号",
    submissionNameField: "氏名",
  });

  assert.equal(result.summary.rosterCount, 3);
  assert.equal(result.summary.submittedCount, 1);
  assert.equal(result.summary.missingCount, 2);
  assert.equal(result.summary.outsideRosterCount, 1);
  assert.equal(result.summary.duplicateCount, 1);
  assert.deepEqual(result.missing.map((student) => student.name), ["石田", "上原"]);
});

test("buildMissingCsv creates teacher-friendly CSV", () => {
  const csv = buildMissingCsv([
    { id: "2", name: "石田" },
    { id: "3", name: "上原" },
  ]);
  assert.equal(csv, "出席番号,氏名\n2,石田\n3,上原");
});

