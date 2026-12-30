const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('folio', {
  storeLoad: () => ipcRenderer.invoke('store:load'),
  storeSave: (data) => ipcRenderer.invoke('store:save', data),

  openFilesDialog: () => ipcRenderer.invoke('dialog:openFiles'),
  openFolderDialog: () => ipcRenderer.invoke('dialog:openFolder'),

  readFile: (filePath) => ipcRenderer.invoke('fs:readFile', filePath),
  readDirTree: (folderPath) => ipcRenderer.invoke('fs:readDirTree', folderPath),
  searchInFolder: (folderPath, query) => ipcRenderer.invoke('fs:searchInFolder', { folderPath, query }),
  revealInExplorer: (filePath) => ipcRenderer.invoke('fs:revealInExplorer', filePath),
  getUserDataPath: () => ipcRenderer.invoke('fs:getUserDataPath'),
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),

  wikiList: () => ipcRenderer.invoke('wiki:list'),
  wikiLoad: (wikiId) => ipcRenderer.invoke('wiki:load', wikiId),
  wikiSave: (wiki) => ipcRenderer.invoke('wiki:save', wiki),
  wikiDelete: (wikiId) => ipcRenderer.invoke('wiki:delete', wikiId),
  wikiScan: (repoPath) => ipcRenderer.invoke('wiki:scan', repoPath),
  wikiReadFiles: (repoPath, relPaths) => ipcRenderer.invoke('wiki:readFiles', { repoPath, relPaths }),
  wikiRetrieve: (repoPath, query, topK) => ipcRenderer.invoke('wiki:retrieve', { repoPath, query, topK }),
  wikiCloneRepo: (rawUrl) => ipcRenderer.invoke('wiki:cloneRepo', rawUrl),
  wikiJoinPath: (base, rel) => ipcRenderer.invoke('wiki:joinPath', { base, rel }),
  wikiGetSourceMtimes: (repoPath, relPaths) => ipcRenderer.invoke('wiki:getSourceMtimes', { repoPath, relPaths }),
  wikiCheckStale: (repoPath, pages) => ipcRenderer.invoke('wiki:checkStale', { repoPath, pages }),
  wikiExportFolder: (wiki) => ipcRenderer.invoke('wiki:exportFolder', wiki),

  getPathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return file.path || '';
    }
  },

  aiStatus: () => ipcRenderer.invoke('ai:status'),
  aiStream: (payload) => ipcRenderer.invoke('ai:stream', payload),
  aiCancel: (requestId) => ipcRenderer.invoke('ai:cancel', requestId),

  onAiChunk: (cb) => {
    const listener = (_event, data) => cb(data);
    ipcRenderer.on('ai:chunk', listener);
    return () => ipcRenderer.removeListener('ai:chunk', listener);
  },
  onAiDone: (cb) => {
    const listener = (_event, data) => cb(data);
    ipcRenderer.on('ai:done', listener);
    return () => ipcRenderer.removeListener('ai:done', listener);
  },
  onAiError: (cb) => {
    const listener = (_event, data) => cb(data);
    ipcRenderer.on('ai:error', listener);
    return () => ipcRenderer.removeListener('ai:error', listener);
  },
  onOpenFile: (cb) => {
    const listener = (_event, filePath) => cb(filePath);
    ipcRenderer.on('app:openFile', listener);
    return () => ipcRenderer.removeListener('app:openFile', listener);
  },
});
