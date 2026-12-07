(() => {
  let lastHref = "";
  let lastPayload = "";
  let refreshTimer;

  function getProblemRoute() {
    const path = window.location.pathname;
    const problemset = path.match(/^\/problemset\/problem\/(\d+)\/([^/]+)/);
    const contest = path.match(/^\/contest\/(\d+)\/problem\/([^/]+)/);
    const gym = path.match(/^\/gym\/(\d+)\/problem\/([^/]+)/);
    const match = problemset || contest || gym;

    if (!match) return null;

    return {
      contestId: Number(match[1]),
      index: decodeURIComponent(match[2]),
      url: `${window.location.origin}${path}`
    };
  }

  function textFromPre(pre) {
    const lines = Array.from(pre.querySelectorAll(".test-example-line"));
    if (lines.length) {
      return lines.map((line) => line.innerText ?? line.textContent ?? "").join("\n");
    }
    return pre.innerText ?? pre.textContent ?? "";
  }

  function readProblem() {
    const route = getProblemRoute();
    if (!route) return null;

    const statement = document.querySelector("#problem-statement, .problem-statement");
    const titleElement = statement?.querySelector(".title");
    const rawTitle = titleElement?.innerText?.trim() ?? "";
    const name = rawTitle.replace(new RegExp(`^${route.index.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\.\\s*`), "");
    const sampleRoot = statement?.querySelector(".sample-test");
    const inputs = Array.from(sampleRoot?.querySelectorAll(".input pre") ?? []);
    const outputs = Array.from(sampleRoot?.querySelectorAll(".output pre") ?? []);
    const samples = inputs.map((input, index) => ({
      id: `sample-${index + 1}`,
      problemId: `${route.contestId}${route.index}`,
      input: textFromPre(input),
      expectedOutput: outputs[index] ? textFromPre(outputs[index]) : "",
      type: "sample",
      enabled: true
    }));

    const timeLimit = statement?.querySelector(".time-limit")?.innerText?.trim();
    const memoryLimit = statement?.querySelector(".memory-limit")?.innerText?.trim();

    return {
      problemId: `${route.contestId}${route.index}`,
      key: `cf:${route.contestId}:${route.index}`,
      contestId: route.contestId,
      index: route.index,
      name: name || rawTitle || `${route.contestId}${route.index}`,
      url: route.url,
      timeLimit: timeLimit || undefined,
      memoryLimit: memoryLimit || undefined,
      samples
    };
  }

  function publish() {
    const problem = readProblem();
    const serialized = JSON.stringify(problem);
    if (serialized === lastPayload) return;
    lastPayload = serialized;
    const message = problem
      ? { type: "PROBLEM_DETECTED", problem }
      : { type: "PROBLEM_CLEARED" };
    chrome.runtime.sendMessage(message).catch(() => {});
  }

  function schedulePublish() {
    clearTimeout(refreshTimer);
    refreshTimer = window.setTimeout(publish, 180);
  }

  function checkUrl() {
    if (window.location.href === lastHref) return;
    lastHref = window.location.href;
    lastPayload = "";
    schedulePublish();
  }

  publish();
  const observer = new MutationObserver(schedulePublish);
  if (document.body) observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  window.addEventListener("popstate", checkUrl);
  window.addEventListener("hashchange", checkUrl);
  window.setInterval(checkUrl, 800);
})();