const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('esmsAPI', {
  dbGet:       (k)    => ipcRenderer.invoke('db-get', k),
  dbSet:       (k,v)  => ipcRenderer.invoke('db-set', k, v),
  dbDel:       (k)    => ipcRenderer.invoke('db-del', k),
  getHWID:     ()     => ipcRenderer.invoke('get-hwid'),
  getStatus:   ()     => ipcRenderer.invoke('get-status'),
  activate:    (key)  => ipcRenderer.invoke('activate', key),
  openFolder:  ()     => ipcRenderer.invoke('open-folder'),
  minimize:    ()     => ipcRenderer.send('win-minimize'),
  maximize:    ()     => ipcRenderer.send('win-maximize'),
  close:       ()     => ipcRenderer.send('win-close'),
  goToApp:     ()     => ipcRenderer.send('go-to-app'),
});
