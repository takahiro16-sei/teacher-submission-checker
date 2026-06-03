import {
  analyzeSubmissions,
  buildMissingCsv,
  guessField,
  parseCsv,
  rowsToObjects,
} from "./checker.js";

const state = {
  roster: { headers: [], records: [], fileName: "" },
  submissions: { headers: [], records: [], fileName: "" },
  result: null,
};

const elements = {
  rosterFile: document.querySelector("#roster-file"),
  submissionFile: document.querySelector("#submission-file"),
  rosterIdField: document.querySelector("#roster-id-field"),
  rosterNameField: document.querySelector("#roster-name-field"),
  submissionIdField: document.querySelector("#submission-id-field"),
  submissionNameField: document.querySelector("#submission-name-field"),
  analyzeButton: document.querySelector("#analyze-button"),
  sampleButton: document.querySelector("#sample-button"),
  exportMissingButton: document.querySelector("#export-missing-button"),
  resetButton: document.querySelector("#reset-button"),
  status: document.querySelector("#status"),
  summary: document.querySelector("#summary"),
  submittedBody: document.querySelector("#submitted-body"),
  missingBody: document.querySelector("#missing-body"),
  outsideBody: document.querySelector("#outside-body"),
  duplicateBody: document.querySelector("#duplicate-body"),
  rosterMeta: document.querySelector("#roster-meta"),
  submissionMeta: document.querySelector("#submission-meta"),
};

elements.rosterFile.addEventListener("change", async (event) => {
  await loadCsv(event.target.files[0], "roster");
});

elements.submissionFile.addEventListener("change", async (event) => {
  await loadCsv(event.target.files[0], "submissions");
});

elements.analyzeButton.addEventListener("click", runAnalysis);
elements.sampleButton.addEventListener("click", loadSampleData);
elements.exportMissingButton.addEventListener("click", exportMissingCsv);
elements.resetButton.addEventListener("click", resetAll);

async function loadCsv(file, kind) {
  if (!file) return;
  const text = await file.text();
  const { headers, records } = rowsToObjects(parseCsv(text));
  state[kind] = { headers, records, fileName: file.name };
  updateFieldOptions(kind);
  updateMeta();
  setStatus(`${file.name} を読み込みました。`);
  elements.analyzeButton.disabled = !canAnalyze();
}

function updateFieldOptions(kind) {
  const source = state[kind];
  const idSelect = kind === "roster" ? elements.rosterIdField : elements.submissionIdField;
  const nameSelect = kind === "roster" ? elements.rosterNameField : elements.submissionNameField;

  fillSelect(idSelect, source.headers);
  fillSelect(nameSelect, source.headers);

  idSelect.value = guessField(source.headers, ["出席番号", "番号", "学籍番号", "student id", "id", "メールアドレス"]);
  nameSelect.value = guessField(source.headers, ["氏名", "名前", "生徒氏名", "name", "お名前"]);
}

function fillSelect(select, headers) {
  select.innerHTML = "";
  headers.forEach((header) => {
    const option = document.createElement("option");
    option.value = header;
    option.textContent = header;
    select.append(option);
  });
  select.disabled = headers.length === 0;
}

function canAnalyze() {
  return state.roster.records.length > 0 && state.submissions.records.length > 0;
}

function runAnalysis() {
  if (!canAnalyze()) {
    setStatus("名簿CSVと提出CSVを読み込んでください。", true);
    return;
  }

  state.result = analyzeSubmissions({
    rosterRecords: state.roster.records,
    submissionRecords: state.submissions.records,
    rosterIdField: elements.rosterIdField.value,
    rosterNameField: elements.rosterNameField.value,
    submissionIdField: elements.submissionIdField.value,
    submissionNameField: elements.submissionNameField.value,
  });

  renderResult();
  setStatus("照合が完了しました。");
}

function renderResult() {
  const { summary, submitted, missing, outsideRoster, duplicates } = state.result;
  elements.summary.innerHTML = "";
  [
    ["名簿", `${summary.rosterCount}人`],
    ["提出済み", `${summary.submittedCount}人`],
    ["未提出", `${summary.missingCount}人`],
    ["提出率", `${summary.completionRate}%`],
    ["名簿外", `${summary.outsideRosterCount}件`],
    ["重複", `${summary.duplicateCount}件`],
  ].forEach(([label, value]) => {
    const item = document.createElement("div");
    item.className = "metric";
    item.innerHTML = `<span>${label}</span><strong>${value}</strong>`;
    elements.summary.append(item);
  });

  renderRows(elements.submittedBody, submitted.map(({ student, submissions }) => [
    student.id,
    student.name,
    `${submissions.length}件`,
  ]));
  renderRows(elements.missingBody, missing.map((student) => [student.id, student.name]));
  renderRows(elements.outsideBody, outsideRoster.map((submission) => [
    submission.id,
    submission.name || "(氏名なし)",
    `${submission.rowNumber}行目`,
  ]));
  renderRows(elements.duplicateBody, duplicates.map(({ student, submissions }) => [
    student.id,
    student.name,
    `${submissions.length}件`,
  ]));

  elements.exportMissingButton.disabled = missing.length === 0;
}

function renderRows(body, rows) {
  body.innerHTML = "";
  if (rows.length === 0) {
    const empty = document.createElement("tr");
    empty.innerHTML = `<td colspan="3" class="empty">該当なし</td>`;
    body.append(empty);
    return;
  }

  rows.forEach((row) => {
    const tr = document.createElement("tr");
    row.forEach((cell) => {
      const td = document.createElement("td");
      td.textContent = cell;
      tr.append(td);
    });
    body.append(tr);
  });
}

function exportMissingCsv() {
  if (!state.result) return;
  const csv = buildMissingCsv(state.result.missing);
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "missing-submissions.csv";
  link.click();
  URL.revokeObjectURL(url);
}

function resetAll() {
  state.roster = { headers: [], records: [], fileName: "" };
  state.submissions = { headers: [], records: [], fileName: "" };
  state.result = null;
  elements.rosterFile.value = "";
  elements.submissionFile.value = "";
  [elements.rosterIdField, elements.rosterNameField, elements.submissionIdField, elements.submissionNameField].forEach((select) => {
    select.innerHTML = "";
    select.disabled = true;
  });
  elements.summary.innerHTML = "";
  [elements.submittedBody, elements.missingBody, elements.outsideBody, elements.duplicateBody].forEach((body) => renderRows(body, []));
  elements.analyzeButton.disabled = true;
  elements.exportMissingButton.disabled = true;
  updateMeta();
  setStatus("リセットしました。");
}

async function loadSampleData() {
  const [rosterText, submissionText] = await Promise.all([
    fetch("./samples/roster.csv").then((res) => res.text()),
    fetch("./samples/submissions.csv").then((res) => res.text()),
  ]);
  state.roster = { ...rowsToObjects(parseCsv(rosterText)), fileName: "samples/roster.csv" };
  state.submissions = { ...rowsToObjects(parseCsv(submissionText)), fileName: "samples/submissions.csv" };
  updateFieldOptions("roster");
  updateFieldOptions("submissions");
  updateMeta();
  elements.analyzeButton.disabled = false;
  runAnalysis();
}

function updateMeta() {
  elements.rosterMeta.textContent = state.roster.fileName
    ? `${state.roster.fileName} / ${state.roster.records.length}行`
    : "未読み込み";
  elements.submissionMeta.textContent = state.submissions.fileName
    ? `${state.submissions.fileName} / ${state.submissions.records.length}行`
    : "未読み込み";
}

function setStatus(message, isError = false) {
  elements.status.textContent = message;
  elements.status.classList.toggle("error", isError);
}

resetAll();

