import { deleteCustomTest, getCustomTests, getDraft, saveCustomTest, saveDraft } from "./lib/storage.js";
import { executeCode, fetchLanguages } from "./lib/judge0.js";
import { outputsMatch } from "./lib/output.js";

const byId = (id) => document.getElementById(id);
const state = {
  problem: null,
  tabId: null,
  language: "python",
  languages: [],
  customTests: [],
  results: [],
  settings: { exactWhitespace: false, fontSize: 14, language: "python" },
  controller: null
};

const elements = {
  problemId: byId("problem-id"),
  problemName: byId("problem-name"),
  problemLink: byId("problem-link"),
  problemLimit: byId("problem-limit"),
  languageSelect: byId("language-select"),
  draftLanguage: byId("draft-language"),
  editor: byId("code-editor"),
  editorGutter: document.querySelector(".editor-gutter span"),
  editorCount: byId("editor-count"),
  draftKey: byId("draft-key"),
  saveState: byId("save-state"),
  sampleCount: byId("sample-count"),
  customCount: byId("custom-count"),
  sampleList: byId("sample-list"),
  customList: byId("custom-list"),
  resultList: byId("result-list"),
  runSamples: byId("run-samples-button"),
  runAll: byId("run-all-button"),
  cancel: byId("cancel-button"),
  settingsDialog: byId("settings-dialog"),
  exactOutput: byId("exact-output"),
  fontSize: byId("font-size"),
  fontSizeValue: byId("font-size-value")
};

let draftTimer;
let settingsCommitted = false;

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function currentProblemKey() {
  return state.problem?.key ?? "local:scratch";
}

function updateEditorMeta() {
  const lines = elements.editor.value.split("\n").length;
  elements.editorCount.textContent = `${lines} ${lines === 1 ? "line" : "lines"}`;
  elements.editorGutter.textContent = Array.from({ length: lines }, (_, index) => String(index + 1)).join("\n");
}

function updateRunButtons() {
  const hasCode = elements.editor.value.trim().length > 0;
  const canRun = hasCode && state.languages.length > 0 && !state.controller;
  const samples = state.problem?.samples ?? [];
  const enabledCustom = state.customTests.some((test) => test.enabled);
  elements.runSamples.disabled = !canRun || samples.length === 0;
  elements.runAll.disabled = !canRun || (samples.length === 0 && !enabledCustom);
}

function updateProblemHeading(problem) {
  state.problem = problem;
  elements.problemId.textContent = problem ? `Problem ${problem.problemId}` : "No problem detected";
  elements.problemName.textContent = problem?.name || "Open a Codeforces problem";
  elements.problemLink.hidden = !problem;
  elements.problemLink.href = problem?.url || "#";
  const limits = [problem?.timeLimit, problem?.memoryLimit].filter(Boolean);
  elements.problemLimit.textContent = limits.length ? limits.join(" / ") : "";
  elements.sampleCount.textContent = String(problem?.samples?.length ?? 0);
  renderSamples();
  updateRunButtons();
}

function setActiveTab(tabName) {
  document.querySelectorAll("[data-tab]").forEach((button) => {
    const active = button.dataset.tab === tabName;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", String(active));
  });
  document.querySelectorAll(".test-panel").forEach((panel) => {
    panel.hidden = panel.id !== `panel-${tabName}`;
  });
}

function renderSamples() {
  elements.sampleList.replaceChildren();
  const samples = state.problem?.samples ?? [];
  if (!samples.length) {
    elements.sampleList.append(makeElement("p", "empty-state", "Open a problem with sample tests to load them here."));
    return;
  }

  samples.forEach((test, index) => {
    const card = makeElement("article", "case-card");
    const header = makeElement("div", "case-summary");
    header.append(makeElement("span", "", `Sample ${index + 1}`));
    const runButton = makeElement("button", "", "Run");
    runButton.type = "button";
    runButton.dataset.runSample = test.id;
    runButton.setAttribute("aria-label", `Run sample ${index + 1}`);
    header.append(runButton);

    const details = makeElement("div", "sample-details");
    for (const [label, value] of [["Input", test.input], ["Expected", test.expectedOutput]]) {
      const column = makeElement("div");
      column.append(makeElement("small", "", label));
      column.append(makeElement("pre", "", value));
      details.append(column);
    }
    card.append(header, details);
    elements.sampleList.append(card);
  });
}

function renderCustomTests() {
  elements.customList.replaceChildren();
  elements.customCount.textContent = String(state.customTests.length);
  if (!state.customTests.length) {
    elements.customList.append(makeElement("p", "empty-state", "Add an input to save a custom test for this problem."));
    return;
  }

  state.customTests.forEach((test, index) => {
    const card = makeElement("article", "case-card");
    const header = makeElement("div", "case-summary");
    header.append(makeElement("span", "", `Custom test ${index + 1}`));
    const tools = makeElement("div", "case-tools");
    const runButton = makeElement("button", "", "Run");
    runButton.type = "button";
    runButton.dataset.runCustom = test.id;
    runButton.disabled = !test.enabled;
    runButton.setAttribute("aria-label", `Run custom test ${index + 1}`);
    const deleteButton = makeElement("button", "", "Delete");
    deleteButton.type = "button";
    deleteButton.dataset.deleteCustom = test.id;
    deleteButton.setAttribute("aria-label", `Delete custom test ${index + 1}`);
    tools.append(runButton, deleteButton);
    header.append(tools);

    const body = makeElement("div", "custom-case-body");
    const inputLabel = makeElement("label", "field-label", "Input");
    const input = makeElement("textarea");
    input.value = test.input ?? "";
    input.dataset.customField = "input";
    input.dataset.customId = test.id;
    input.setAttribute("aria-label", `Custom test ${index + 1} input`);
    inputLabel.append(input);

    const expectedLabel = makeElement("label", "field-label", "Expected output (optional)");
    const expected = makeElement("textarea");
    expected.value = test.expectedOutput ?? "";
    expected.dataset.customField = "expectedOutput";
    expected.dataset.customId = test.id;
    expected.setAttribute("aria-label", `Custom test ${index + 1} expected output`);
    expectedLabel.append(expected);

    const options = makeElement("div", "case-options");
    const enabledLabel = makeElement("label");
    const enabled = makeElement("input");
    enabled.type = "checkbox";
    enabled.checked = Boolean(test.enabled);
    enabled.dataset.customField = "enabled";
    enabled.dataset.customId = test.id;
    enabledLabel.append(enabled, document.createTextNode("Include in Run all"));
    const compareLabel = makeElement("label");
    const compare = makeElement("input");
    compare.type = "checkbox";
    compare.checked = Boolean(test.hasExpected);
    compare.dataset.customField = "hasExpected";
    compare.dataset.customId = test.id;
    compareLabel.append(compare, document.createTextNode("Compare output"));
    options.append(enabledLabel, compareLabel);

    body.append(inputLabel, expectedLabel, options);
    card.append(header, body);
    elements.customList.append(card);
  });
}

function renderResults() {
  elements.resultList.replaceChildren();
  if (!state.results.length) {
    elements.resultList.append(makeElement("p", "empty-state", "Run a sample or custom test to see its output here."));
    return;
  }

  state.results.forEach((result, index) => {
    const card = makeElement("article", "result-card");
    const heading = makeElement("div", "result-heading");
    heading.append(makeElement("span", "", result.title));
    const status = makeElement("span", "result-status", result.label);
    if (result.kind === "pass") status.classList.add("is-pass");
    if (result.kind === "fail") status.classList.add("is-fail");
    if (result.kind === "pending") status.classList.add("is-pending");
    heading.append(status);
    card.append(heading);

    if (result.input !== undefined) {
      card.append(makeElement("small", "field-label", "Input"));
      card.append(makeElement("pre", "result-output", result.input));
    }
    if (result.expectedOutput !== undefined) {
      const expectedLabel = makeElement("small", "field-label", "Expected");
      const expectedOutput = makeElement("pre", "result-output", result.expectedOutput);
      card.append(expectedLabel, expectedOutput);
    }
    if (result.actualOutput !== undefined) {
      const actualLabel = makeElement("small", "field-label", "Actual");
      const actualOutput = makeElement("pre", "result-output", result.actualOutput);
      card.append(actualLabel, actualOutput);
      const copyButton = makeElement("button", "text-button", "Copy output");
      copyButton.type = "button";
      copyButton.dataset.copyResult = String(index);
      card.append(copyButton);
    }
    if (result.error) {
      const errorOutput = makeElement("pre", "result-output", result.error);
      card.append(errorOutput);
    }
    if (result.stderr) {
      const stderrLabel = makeElement("small", "field-label", "Standard error");
      card.append(stderrLabel, makeElement("pre", "result-output", result.stderr));
    }
    if (result.meta) card.append(makeElement("p", "result-meta", result.meta));
    if (result.kind === "fail" && result.test) {
      const rerunButton = makeElement("button", "text-button", "Run again");
      rerunButton.type = "button";
      rerunButton.dataset.rerunResult = String(index);
      card.append(rerunButton);
    }
    elements.resultList.append(card);
  });
}

async function loadWorkspace() {
  const problemKey = currentProblemKey();
  elements.draftKey.textContent = state.problem
    ? `Draft: ${state.problem.problemId} / ${state.language}`
    : `Scratch draft / ${state.language}`;

  try {
    const [draft, customTests] = await Promise.all([
      getDraft(problemKey, state.language),
      getCustomTests(problemKey)
    ]);
    elements.editor.value = draft?.sourceCode ?? "";
    elements.editor.scrollTop = 0;
    elements.editorGutter.style.transform = "translateY(0px)";
    state.customTests = customTests.sort((left, right) => left.createdAt - right.createdAt);
    elements.saveState.textContent = "Saved locally";
  } catch (error) {
    elements.saveState.textContent = "Local storage unavailable";
    console.error("Could not load the workspace", error);
  }

  state.results = [];
  renderCustomTests();
  renderResults();
  updateEditorMeta();
  updateRunButtons();
}

async function saveDraftNow() {
  clearTimeout(draftTimer);
  const sourceCode = elements.editor.value;
  elements.saveState.textContent = "Saving…";
  try {
    await saveDraft({
      problemKey: currentProblemKey(),
      language: state.language,
      sourceCode
    });
    elements.saveState.textContent = "Saved locally";
  } catch (error) {
    elements.saveState.textContent = "Draft not saved";
    console.error("Could not save the draft", error);
  }
}

function scheduleDraftSave() {
  elements.saveState.textContent = "Unsaved changes";
  clearTimeout(draftTimer);
  draftTimer = window.setTimeout(saveDraftNow, 400);
}

async function selectLanguage(languageKey) {
  if (!languageKey || languageKey === state.language) return;
  await saveDraftNow();
  state.language = languageKey;
  state.settings.language = languageKey;
  const selected = state.languages.find((language) => language.key === languageKey);
  elements.draftLanguage.textContent = selected?.name ?? languageKey;
  await chrome.storage.local.set({ settings: state.settings });
  await loadWorkspace();
}

async function loadLanguages() {
  elements.draftLanguage.textContent = "Loading languages…";
  try {
    state.languages = await fetchLanguages();
    if (!state.languages.length) throw new Error("No supported language is available from Judge0.");
    elements.languageSelect.replaceChildren();
    state.languages.forEach((language) => {
      const option = document.createElement("option");
      option.value = language.key;
      option.textContent = language.name;
      elements.languageSelect.append(option);
    });
    elements.languageSelect.disabled = false;
    const selected = state.languages.some((language) => language.key === state.settings.language)
      ? state.settings.language
      : state.languages[0].key;
    state.language = selected;
    elements.languageSelect.value = selected;
    elements.draftLanguage.textContent = state.languages.find((language) => language.key === selected).name;
    await loadWorkspace();
  } catch (error) {
    elements.draftLanguage.textContent = "Execution service unavailable";
    elements.languageSelect.replaceChildren(new Option("Languages unavailable", ""));
    elements.languageSelect.disabled = true;
    elements.saveState.textContent = "Judge0 could not be reached";
    console.error("Could not load Judge0 languages", error);
    await loadWorkspace();
    updateRunButtons();
  }
}

async function setProblem(problem, tabId) {
  const nextKey = problem?.key ?? null;
  const oldKey = state.problem?.key ?? null;
  state.tabId = tabId ?? state.tabId;
  if (nextKey === oldKey) {
    updateProblemHeading(problem);
    return;
  }
  state.controller?.abort();
  await saveDraftNow();
  updateProblemHeading(problem);
  await loadWorkspace();
}

function formatExecutionResult(raw, test) {
  const statusId = raw.status?.id;
  const actualOutput = raw.stdout ?? "";
  const hasExpected = Boolean(test.hasExpected);
  const passed = statusId === 3 && (!hasExpected || outputsMatch(test.expectedOutput, actualOutput, state.settings.exactWhitespace));
  const label = statusId === 3
    ? (hasExpected ? (passed ? "Passed" : "Wrong answer") : "Finished")
    : (raw.status?.description ?? "Execution failed");
  const details = [];
  if (raw.time !== null && raw.time !== undefined) details.push(`${raw.time} s`);
  if (raw.memory !== null && raw.memory !== undefined) details.push(`${raw.memory} KB`);

  return {
    title: test.title,
    test,
    label,
    kind: statusId === 3 ? (passed ? "pass" : "fail") : "fail",
    input: test.input,
    expectedOutput: hasExpected ? test.expectedOutput : undefined,
    actualOutput,
    stderr: raw.stderr || "",
    error: raw.compile_output || raw.message || "",
    meta: details.join("  /  ")
  };
}

async function runTests(tests) {
  if (state.controller || !tests.length) return;
  const sourceCode = elements.editor.value;
  if (!sourceCode.trim()) {
    elements.saveState.textContent = "Write code before running tests";
    return;
  }
  const language = state.languages.find((candidate) => candidate.key === state.language);
  if (!language) {
    elements.saveState.textContent = "Choose an available language first";
    return;
  }

  state.controller = new AbortController();
  const signal = state.controller.signal;
  elements.cancel.hidden = false;
  elements.runSamples.disabled = true;
  elements.runAll.disabled = true;
  setActiveTab("results");
  state.results = [];

  try {
    for (const test of tests) {
      if (signal.aborted) break;
      const resultIndex = state.results.length;
      state.results.push({ title: test.title, label: "Queued", kind: "pending" });
      renderResults();
      try {
        state.results[resultIndex] = { title: test.title, label: "Running", kind: "pending" };
        renderResults();
        const response = await executeCode({
          sourceCode,
          languageId: language.id,
          input: test.input,
          signal
        });
        state.results[resultIndex] = formatExecutionResult(response, test);
      } catch (error) {
        state.results[resultIndex] = {
          title: test.title,
          test,
          label: error.name === "AbortError" ? "Cancelled" : "Could not run",
          kind: "fail",
          input: test.input,
          error: error.message
        };
        if (error.name === "AbortError") break;
      }
      renderResults();
    }
  } finally {
    state.controller = null;
    elements.cancel.hidden = true;
    updateRunButtons();
    renderResults();
  }
}

async function addCustomTest() {
  const test = {
    id: crypto.randomUUID(),
    problemKey: currentProblemKey(),
    input: "",
    expectedOutput: "",
    hasExpected: false,
    enabled: true,
    createdAt: Date.now()
  };
  state.customTests.push(test);
  try {
    await saveCustomTest(test);
  } catch (error) {
    state.customTests = state.customTests.filter((candidate) => candidate.id !== test.id);
    elements.saveState.textContent = "Test not saved";
    console.error("Could not create the custom test", error);
    return;
  }
  renderCustomTests();
  updateRunButtons();
  setActiveTab("custom");
  elements.customList.querySelector(`[data-custom-id="${CSS.escape(test.id)}"][data-custom-field="input"]`)?.focus();
}

async function updateCustomTest(id, field, value) {
  const index = state.customTests.findIndex((test) => test.id === id);
  if (index < 0) return;
  state.customTests[index] = { ...state.customTests[index], [field]: value };
  try {
    await saveCustomTest(state.customTests[index]);
  } catch (error) {
    elements.saveState.textContent = "Test not saved";
    console.error("Could not save the custom test", error);
  }
  if (field === "enabled") {
    renderCustomTests();
    updateRunButtons();
  }
}

async function loadSettings() {
  const stored = await chrome.storage.local.get("settings");
  state.settings = { ...state.settings, ...(stored.settings ?? {}) };
  state.settings.fontSize = Math.min(18, Math.max(12, Number(state.settings.fontSize) || 14));
  state.settings.exactWhitespace = Boolean(state.settings.exactWhitespace);
  elements.exactOutput.checked = Boolean(state.settings.exactWhitespace);
  elements.fontSize.value = String(state.settings.fontSize);
  elements.fontSizeValue.textContent = String(state.settings.fontSize);
  document.documentElement.style.setProperty("--editor-size", `${state.settings.fontSize}px`);
}

async function refreshActiveProblem() {
  try {
    const response = await chrome.runtime.sendMessage({ type: "GET_ACTIVE_PROBLEM" });
    await setProblem(response?.problem ?? null, response?.tabId ?? null);
  } catch (error) {
    console.error("Could not read the active Codeforces problem", error);
  }
}

function bindEvents() {
  elements.editor.addEventListener("input", () => {
    updateEditorMeta();
    scheduleDraftSave();
    updateRunButtons();
  });
  elements.editor.addEventListener("scroll", () => {
    elements.editorGutter.style.transform = `translateY(-${elements.editor.scrollTop}px)`;
  });
  elements.editor.addEventListener("keydown", (event) => {
    if (event.key === "Tab") {
      event.preventDefault();
      elements.editor.setRangeText("    ", elements.editor.selectionStart, elements.editor.selectionEnd, "end");
      elements.editor.dispatchEvent(new Event("input", { bubbles: true }));
    } else if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      elements.runAll.click();
    }
  });

  elements.languageSelect.addEventListener("change", (event) => selectLanguage(event.target.value));
  document.querySelectorAll("[data-tab]").forEach((button) => button.addEventListener("click", () => setActiveTab(button.dataset.tab)));
  byId("add-case-button").addEventListener("click", addCustomTest);

  elements.sampleList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-run-sample]");
    if (!button) return;
    const sample = state.problem?.samples.find((candidate) => candidate.id === button.dataset.runSample);
    if (sample) runTests([{
      title: `Sample ${state.problem.samples.indexOf(sample) + 1}`,
      input: sample.input,
      expectedOutput: sample.expectedOutput,
      hasExpected: true
    }]);
  });

  elements.customList.addEventListener("input", (event) => {
    const field = event.target.dataset.customField;
    const id = event.target.dataset.customId;
    if (field && id && field !== "enabled" && field !== "hasExpected") {
      updateCustomTest(id, field, event.target.value);
    }
  });
  elements.customList.addEventListener("change", (event) => {
    const field = event.target.dataset.customField;
    const id = event.target.dataset.customId;
    if (field === "enabled" || field === "hasExpected") updateCustomTest(id, field, event.target.checked);
  });
  elements.customList.addEventListener("click", (event) => {
    const runButton = event.target.closest("[data-run-custom]");
    if (runButton) {
      const test = state.customTests.find((candidate) => candidate.id === runButton.dataset.runCustom);
      if (test) runTests([{
        title: "Custom test",
        input: test.input,
        expectedOutput: test.expectedOutput,
        hasExpected: Boolean(test.hasExpected)
      }]);
      return;
    }
    const deleteButton = event.target.closest("[data-delete-custom]");
    if (deleteButton) {
      const id = deleteButton.dataset.deleteCustom;
      deleteCustomTest(id).then(() => {
        state.customTests = state.customTests.filter((test) => test.id !== id);
        renderCustomTests();
        updateRunButtons();
      }).catch((error) => console.error("Could not delete the custom test", error));
    }
  });

  elements.resultList.addEventListener("click", async (event) => {
    const rerunButton = event.target.closest("[data-rerun-result]");
    if (rerunButton) {
      const result = state.results[Number(rerunButton.dataset.rerunResult)];
      if (result?.test) runTests([result.test]);
      return;
    }
    const button = event.target.closest("[data-copy-result]");
    if (!button) return;
    const result = state.results[Number(button.dataset.copyResult)];
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.actualOutput ?? "");
      button.textContent = "Copied";
    } catch {
      button.textContent = "Copy unavailable";
    }
  });

  elements.runSamples.addEventListener("click", () => {
    const samples = (state.problem?.samples ?? []).map((sample, index) => ({
      title: `Sample ${index + 1}`,
      input: sample.input,
      expectedOutput: sample.expectedOutput,
      hasExpected: true
    }));
    runTests(samples);
  });
  elements.runAll.addEventListener("click", () => {
    const samples = (state.problem?.samples ?? []).map((sample, index) => ({
      title: `Sample ${index + 1}`,
      input: sample.input,
      expectedOutput: sample.expectedOutput,
      hasExpected: true
    }));
    const custom = state.customTests.filter((test) => test.enabled).map((test, index) => ({
      title: `Custom test ${index + 1}`,
      input: test.input,
      expectedOutput: test.expectedOutput,
      hasExpected: Boolean(test.hasExpected)
    }));
    runTests([...samples, ...custom]);
  });
  elements.cancel.addEventListener("click", () => state.controller?.abort());

  byId("settings-button").addEventListener("click", () => {
    settingsCommitted = false;
    elements.settingsDialog.showModal();
  });
  elements.fontSize.addEventListener("input", () => {
    elements.fontSizeValue.textContent = elements.fontSize.value;
    document.documentElement.style.setProperty("--editor-size", `${elements.fontSize.value}px`);
  });
  byId("settings-form").addEventListener("submit", async (event) => {
    if (event.submitter?.id !== "save-settings-button") return;
    event.preventDefault();
    state.settings.exactWhitespace = elements.exactOutput.checked;
    state.settings.fontSize = Number(elements.fontSize.value);
    await chrome.storage.local.set({ settings: state.settings });
    settingsCommitted = true;
    elements.settingsDialog.close();
  });
  elements.settingsDialog.addEventListener("close", () => {
    if (!settingsCommitted) {
      elements.exactOutput.checked = state.settings.exactWhitespace;
      elements.fontSize.value = String(state.settings.fontSize);
      elements.fontSizeValue.textContent = String(state.settings.fontSize);
      document.documentElement.style.setProperty("--editor-size", `${state.settings.fontSize}px`);
    }
    settingsCommitted = false;
  });

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === "PROBLEM_UPDATED" && state.tabId !== null && message.tabId === state.tabId) {
      setProblem(message.problem ?? null, message.tabId);
    }
  });
  chrome.tabs.onActivated.addListener(() => refreshActiveProblem());
  window.addEventListener("pagehide", () => saveDraftNow());
}

async function initialize() {
  bindEvents();
  try {
    await loadSettings();
  } catch (error) {
    console.error("Could not load preferences", error);
  }
  await Promise.all([refreshActiveProblem(), loadLanguages()]);
  updateEditorMeta();
}

initialize();