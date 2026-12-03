// The error page has no script of its own: this wires its Retry button to the main process.
const { contextBridge, ipcRenderer } = require('electron');

const retry = () => ipcRenderer.invoke('difit:retry');

contextBridge.exposeInMainWorld('difitLauncher', { retry });

window.addEventListener('DOMContentLoaded', () => {
  document.getElementById('retry')?.addEventListener('click', () => {
    void retry();
  });
});
