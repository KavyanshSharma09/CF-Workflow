# CF Companion architecture

## Current package

The loadable extension is under `extension/` and deliberately has no build toolchain.

- `content.js` runs only on Codeforces pages. It normalizes supported problem URLs, reads statement metadata and sample blocks, and sends structured problem events.
- `background.js` stores the active problem by tab in `chrome.storage.session` and answers side-panel requests. It does not retain important state in service-worker globals.
- `sidepanel.js` coordinates the workspace, tabs, local draft/test storage, test comparison, and rendering.
- `lib/storage.js` stores drafts and custom test cases in versioned IndexedDB object stores. Draft keys include both the normalized problem key and language.
- `lib/judge0.js` discovers language IDs and submits code to Judge0 CE using its token-and-poll workflow.
- `lib/output.js` normalizes line endings and, unless exact comparison is enabled, trailing spaces and one final newline.

## Data flow

1. The Codeforces content script detects the current route and extracts samples from the statement DOM.
2. The service worker keeps the detected problem associated with its tab so the side panel can restore it when opened.
3. The side panel loads the draft and custom tests for the problem/language key from IndexedDB.
4. On an explicit run action, source and input are sent to Judge0. The returned stdout/stderr/status are compared and displayed by the side panel.

Code execution, official submission tracking, and repository synchronization are separate concerns. In particular, editor contents are never treated as accepted source.

## Permission and trust boundaries

The manifest requests `activeTab`, `sidePanel`, and `storage`, with host access limited to Codeforces and Judge0 CE. The content script only reads page data; it does not receive GitHub credentials. Judge0 is an external execution service: users are told before running that source and test input are sent there, and no source is run in the extension's privileged context.

## Follow-on work

1. Replace the textarea with Monaco after introducing a reproducible local build and extension-compatible bundled assets.
2. Add Codeforces submission tracking with unique submission IDs and authoritative accepted-source retrieval.
3. Register and validate a secure GitHub authorization flow before implementing repository selection and durable, deduplicated sync jobs.
4. Add README maintenance, history/statistics, and integration/end-to-end coverage after those services have stable contracts.