const problemKeyForTab = (tabId) => `activeProblem:${tabId}`;

chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.session.remove(problemKeyForTab(tabId));
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "PROBLEM_DETECTED" && Number.isInteger(sender.tab?.id)) {
    const tabId = sender.tab.id;
    chrome.storage.session
      .set({ [problemKeyForTab(tabId)]: message.problem })
      .then(() => chrome.runtime.sendMessage({ type: "PROBLEM_UPDATED", tabId, problem: message.problem }).catch(() => {}));
    return false;
  }

  if (message?.type === "PROBLEM_CLEARED" && Number.isInteger(sender.tab?.id)) {
    const tabId = sender.tab.id;
    chrome.storage.session.remove(problemKeyForTab(tabId)).then(() => {
      chrome.runtime.sendMessage({ type: "PROBLEM_UPDATED", tabId, problem: null }).catch(() => {});
    });
    return false;
  }

  if (message?.type === "GET_ACTIVE_PROBLEM") {
    chrome.tabs.query({ active: true, lastFocusedWindow: true }).then(async ([tab]) => {
      if (!Number.isInteger(tab?.id)) {
        sendResponse({ problem: null });
        return;
      }
      const key = problemKeyForTab(tab.id);
      const stored = await chrome.storage.session.get(key);
      sendResponse({ tabId: tab.id, problem: stored[key] ?? null });
    }).catch(() => sendResponse({ problem: null }));
    return true;
  }

  return false;
});