const JUDGE0_BASE_URL = "https://ce.judge0.com";
const POLL_INTERVAL_MS = 1400;
const MAX_WAIT_MS = 30000;

const sleep = (milliseconds, signal) => new Promise((resolve, reject) => {
  if (signal?.aborted) {
    reject(new DOMException("Execution cancelled.", "AbortError"));
    return;
  }

  const finish = () => {
    signal?.removeEventListener("abort", abort);
    resolve();
  };
  const abort = () => {
    window.clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
    reject(new DOMException("Execution cancelled.", "AbortError"));
  };
  const timer = window.setTimeout(finish, milliseconds);
  signal?.addEventListener("abort", abort, { once: true });
});

async function readJson(response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body.error ?? body.message ?? `Judge0 returned HTTP ${response.status}.`);
  }
  return body;
}

export async function fetchLanguages(signal) {
  const response = await fetch(`${JUDGE0_BASE_URL}/languages`, { signal });
  const data = await readJson(response);
  if (!Array.isArray(data)) throw new Error("Judge0 returned an unexpected language list.");

  const groups = [
    ["python", /^Python \(/],
    ["cpp", /^C\+\+ \(/],
    ["java", /^Java \(/],
    ["rust", /^Rust \(/],
    ["javascript", /^JavaScript \(/],
    ["go", /^Go \(/]
  ];
  return groups.flatMap(([key, pattern]) => {
    const candidates = data
      .filter((language) => pattern.test(language.name) && !/for ML/i.test(language.name))
      .sort((left, right) => right.id - left.id);
    return candidates.slice(0, 1).map((language) => ({
      key,
      id: language.id,
      name: language.name
    }));
  });
}

export async function executeCode({ sourceCode, languageId, input, signal }) {
  const submissionResponse = await fetch(`${JUDGE0_BASE_URL}/submissions?base64_encoded=false&wait=false`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      source_code: sourceCode,
      language_id: languageId,
      stdin: input,
      cpu_time_limit: 5,
      memory_limit: 256000
    }),
    signal
  });
  const submission = await readJson(submissionResponse);
  if (!submission.token) throw new Error("Judge0 did not return an execution token.");

  const deadline = Date.now() + MAX_WAIT_MS;
  while (Date.now() < deadline) {
    await sleep(POLL_INTERVAL_MS, signal);
    const response = await fetch(
      `${JUDGE0_BASE_URL}/submissions/${encodeURIComponent(submission.token)}?base64_encoded=false&fields=*`,
      { signal }
    );
    const result = await readJson(response);
    if (result.status?.id > 2) return result;
  }
  throw new Error("Execution is still pending after 30 seconds. Try again shortly.");
}