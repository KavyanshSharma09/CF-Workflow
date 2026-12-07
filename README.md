# CF Companion

CF Companion is a Chrome Manifest V3 side panel for working through Codeforces problems. This initial workspace detects problem pages, extracts sample cases, keeps drafts and custom tests locally, and runs code through Judge0 CE.

## Load the extension

1. Open `chrome://extensions` in Chrome and enable Developer mode.
2. Choose **Load unpacked** and select the `extension` directory in this repository.
3. Open a Codeforces problem and use the extension toolbar button to open the side panel.

The extension is plain HTML, CSS, and JavaScript so it can be loaded directly; Node.js or a build step is not required. Chrome 114 or newer is required for the side panel API.

## Included in this milestone

- Problem URL detection for `/problemset/problem`, `/contest/.../problem`, and `/gym/.../problem` pages.
- Sample input/output extraction and per-problem workspaces.
- Independent local drafts per problem and Judge0 language, plus persistent custom test cases.
- Judge0 CE language discovery and asynchronous execution for its available Python, C++, Java, Rust, JavaScript, and Go runtimes.
- Configurable output comparison, test result details, cancellation, output copying, and keyboard run/indent shortcuts.

## Execution and privacy

Source code and test input are sent to the public `https://ce.judge0.com` service only after the user runs a test. Judge0 language IDs are fetched from that service instead of being hard-coded. Do not send secrets or private credentials in code. The extension does not execute submitted code in its own privileged context.

Cancel stops local polling; a run already queued on Judge0 may still finish remotely.

Drafts and custom tests are kept in extension-origin IndexedDB; small preferences use `chrome.storage.local`. No editor draft is treated as an accepted submission.

## Not included yet

This milestone does not provide Monaco, official Codeforces verdict tracking/source retrieval, GitHub authorization or synchronization, README generation, or submission statistics. GitHub synchronization needs a registered secure authorization flow and should only be added together with exact accepted-source retrieval and durable sync-job handling; this package does not request or store a personal access token.

See [the architecture notes](docs/ARCHITECTURE.md) for boundaries and next steps.