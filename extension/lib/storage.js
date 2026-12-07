const DATABASE_NAME = "cf-companion-workspace";
const DATABASE_VERSION = 1;

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains("drafts")) {
        database.createObjectStore("drafts", { keyPath: "id" });
      }
      if (!database.objectStoreNames.contains("customTests")) {
        const tests = database.createObjectStore("customTests", { keyPath: "id" });
        tests.createIndex("problemKey", "problemKey", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open local workspace storage."));
  });
}

async function withStore(storeName, mode, action) {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, mode);
    const request = action(transaction.objectStore(storeName));
    transaction.oncomplete = () => {
      database.close();
      resolve(request?.result);
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? request?.error ?? new Error("Workspace storage failed."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error("Workspace storage was interrupted."));
    };
  });
}

export function getDraft(problemKey, language) {
  return withStore("drafts", "readonly", (store) => store.get(`${problemKey}::${language}`));
}

export function saveDraft(draft) {
  return withStore("drafts", "readwrite", (store) => store.put({
    ...draft,
    id: `${draft.problemKey}::${draft.language}`,
    updatedAt: Date.now()
  }));
}

export function getCustomTests(problemKey) {
  return withStore("customTests", "readonly", (store) => store.index("problemKey").getAll(problemKey));
}

export function saveCustomTest(test) {
  return withStore("customTests", "readwrite", (store) => store.put(test));
}

export function deleteCustomTest(id) {
  return withStore("customTests", "readwrite", (store) => store.delete(id));
}