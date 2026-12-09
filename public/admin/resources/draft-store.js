const dbName = 'fluxian-study-draft-v1';
let connection;
function open() {
  if (!connection) connection = new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('drafts');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('草稿数据库被其他标签页占用'));
  });
  return connection;
}
let queue = Promise.resolve();
function transact(mode, action) {
  const task = queue.catch(() => {}).then(async () => {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('drafts', mode);
      const request = action(tx.objectStore('drafts'));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = tx.onerror = () => reject(tx.error || request.error || new Error('草稿存储失败'));
    });
  });
  queue = task;
  return task;
}
export const readDraft = (key = 'current') => transact('readonly', store => store.get(key));
export const writeDraft = (value, key = 'current') => transact('readwrite', store => store.put(value, key));
export const clearDraft = (key = 'current') => transact('readwrite', store => store.delete(key));

export const listDraftKeys = () => transact('readonly', store => store.getAllKeys());
