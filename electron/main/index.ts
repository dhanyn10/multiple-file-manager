import { app, BrowserWindow, ipcMain, dialog, shell } from 'electron'
import type { IpcMainEvent, IpcMainInvokeEvent } from 'electron'
import fs from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import Store from 'electron-store'
import path from 'node:path'
import {
  getErrorMessage,
  getSafeExternalUrl,
  resolveDirectoryPath,
} from './security'
import type { RenameOperation } from './security'
import {
  moveFileToAppTrash,
  restoreTrashEntry,
  type TrashEntry,
} from './trash'
import {
  buildDeletePlan,
  buildRenamePlan,
  buildRestorePlan,
  type DeletePlanItem,
  type RenamePlanItem,
  type RestorePlanItem,
} from './operations'
import { IPC_CHANNELS } from '../../src/shared/ipc/contract'
import type { BulkOperationItemResult, BulkOperationResult } from '../../src/shared/ipc/contract'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// The built directory structure
//
// ├─┬─┬ dist
// │ │ └── index.html
// │ │
// │ ├─┬ dist-electron
// │ │ ├── main.js
// │ │ └── preload.mjs
// │
process.env.APP_ROOT = path.join(__dirname, '..')

// 🚧 Use ['ENV_NAME'] avoid vite:define plugin - Vite@2.x
export const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL']
export const MAIN_DIST = path.join(process.env.APP_ROOT, 'dist-electron')
export const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist')

process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL ? path.join(process.env.APP_ROOT, 'public') : RENDERER_DIST

let win: BrowserWindow | null
let activeDirectory: string | null = null

function resolveActiveDirectory(dirPath: unknown): string {
  const resolvedDir = resolveDirectoryPath(dirPath);
  if (activeDirectory === null || resolvedDir !== activeDirectory) {
    throw new Error('Directory is not the active selection');
  }
  return resolvedDir;
}

interface StoreSchema {
  renameHistory: RenameOperation[]
  trashEntries: TrashEntry[]
}

// Initialize electron-store
const store = new Store<StoreSchema>({
  defaults: { renameHistory: [], trashEntries: [] }
})

function getAppTrashDirectory(): string {
  return path.join(app.getPath('userData'), 'trash')
}

// Log the path to the console for easy access
console.log('Electron-store data path:', store.path);

function isTrustedAppUrl(value: string): boolean {
  try {
    const targetUrl = new URL(value);
    if (VITE_DEV_SERVER_URL) {
      return targetUrl.origin === new URL(VITE_DEV_SERVER_URL).origin;
    }
    const appUrl = new URL(pathToFileURL(path.join(RENDERER_DIST, 'index.html')).toString());
    return targetUrl.protocol === appUrl.protocol && targetUrl.pathname === appUrl.pathname;
  } catch {
    return false;
  }
}

function isTrustedSender(event: IpcMainEvent | IpcMainInvokeEvent): boolean {
  try {
    const senderUrl = event.senderFrame?.url ?? event.sender.getURL();
    return isTrustedAppUrl(senderUrl);
  } catch {
    return false;
  }
}

function openSafeExternalUrl(value: unknown): void {
  const safeUrl = getSafeExternalUrl(value);
  if (!safeUrl) return;
  void shell.openExternal(safeUrl).catch(err => {
    console.error('Failed to open external link:', err);
  });
}

function createWindow() {
  win = new BrowserWindow({
    icon: path.join(process.env.VITE_PUBLIC, 'mfm-icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  win.webContents.setWindowOpenHandler(({ url }) => {
    openSafeExternalUrl(url);
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (isTrustedAppUrl(url)) return;
    event.preventDefault();
    openSafeExternalUrl(url);
  });

  // Test active push message to Renderer-process.
  win.webContents.on('did-finish-load', () => {
    win?.webContents.send(IPC_CHANNELS.mainProcessMessage, (new Date).toLocaleString())
  })

  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL)
  } else {
    // win.loadFile('dist/index.html')
    win.loadFile(path.join(RENDERER_DIST, 'index.html'))
  }
}

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
    win = null
  }
})

app.on('activate', () => {
  // On OS X it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
  }
})

app.whenReady().then(() => {
  createWindow()

  ipcMain.on(IPC_CHANNELS.openDirectoryDialog, (event) => {
    if (!isTrustedSender(event)) return;
    dialog.showOpenDialog({
      properties: ['openDirectory']
    }).then(result => {
      if (!result.canceled && result.filePaths.length > 0) {
        activeDirectory = resolveDirectoryPath(result.filePaths[0]);
        event.sender.send(IPC_CHANNELS.directorySelected, activeDirectory);
      }
    }).catch(err => {
      console.log(err);
    });
  });

  ipcMain.on(IPC_CHANNELS.getDirectoryContents, (event, dirPath: unknown) => {
    if (!isTrustedSender(event)) return;
    let resolvedDir: string;
    try {
      resolvedDir = resolveActiveDirectory(dirPath);
    } catch (err) {
      console.error('Invalid directory path:', err);
      event.sender.send(IPC_CHANNELS.directoryContents, []);
      return;
    }

    fs.readdir(resolvedDir, { withFileTypes: true }, (err, dirents) => {
      if (err) {
        console.error("Failed to read directory:", err);
        event.sender.send(IPC_CHANNELS.directoryContents, []);
        return;
      }
      const fileList = dirents.map(dirent => ({
        name: dirent.name,
        isDirectory: dirent.isDirectory(),
      }));
      
      // Sort the list: folders first, then files, then alphabetically
      fileList.sort((a, b) => {
        if (a.isDirectory && !b.isDirectory) return -1;
        if (!a.isDirectory && b.isDirectory) return 1;
        return a.name.localeCompare(b.name);
      });

      event.sender.send(IPC_CHANNELS.directoryContents, fileList);
    });
  });

  ipcMain.handle(IPC_CHANNELS.executeRename, async (event, dirPath: unknown, operations: unknown): Promise<BulkOperationResult> => {
    if (!isTrustedSender(event)) return { success: false, error: 'Untrusted sender', results: [] };
    const results: BulkOperationItemResult[] = [];
    const currentHistory = store.get('renameHistory') || [];
    let plan: RenamePlanItem[] = [];
    try {
      const resolvedDir = resolveActiveDirectory(dirPath);
      plan = await buildRenamePlan(resolvedDir, operations);

      for (const { operation, oldPath, newPath } of plan) {
        await fs.promises.rename(oldPath, newPath);
        results.push({ item: operation.originalName, target: operation.newName, success: true });
        currentHistory.unshift({ originalName: operation.originalName, newName: operation.newName, timestamp: new Date().toISOString() });
      }
      if (results.length > 0) store.set('renameHistory', currentHistory.slice(0, 1000));
      return { success: true, results };
    } catch (err) {
      if (results.length > 0) store.set('renameHistory', currentHistory.slice(0, 1000));
      const failed = plan[results.length];
      if (failed) {
        results.push({
          item: failed.operation.originalName,
          target: failed.operation.newName,
          success: false,
          error: getErrorMessage(err),
        });
      }
      console.error('An error occurred during rename or history update:', err);
      return { success: false, error: getErrorMessage(err), results };
    }
  });

  ipcMain.handle(IPC_CHANNELS.executeDelete, async (event, dirPath: unknown, filesToDelete: unknown): Promise<BulkOperationResult> => {
    if (!isTrustedSender(event)) return { success: false, error: 'Untrusted sender', results: [] };
    const results: BulkOperationItemResult[] = [];
    const trashEntries = store.get('trashEntries', []);
    let plan: DeletePlanItem[] = [];
    try {
      const resolvedDir = resolveActiveDirectory(dirPath);
      plan = await buildDeletePlan(resolvedDir, filesToDelete);
      const trashDirectory = getAppTrashDirectory();

      for (const { fileName, fullPath } of plan) {
        const trashEntry = await moveFileToAppTrash(trashDirectory, fullPath, resolvedDir, fileName);
        trashEntries.push(trashEntry);
        store.set('trashEntries', trashEntries);
        results.push({ item: fileName, success: true });
      }
      return { success: true, results };
    } catch (err) {
      const failed = plan[results.length];
      if (failed) {
        results.push({ item: failed.fileName, success: false, error: getErrorMessage(err) });
      }
      console.error('An error occurred during delete:', err);
      return { success: false, error: getErrorMessage(err), results };
    }
  });

  ipcMain.handle(IPC_CHANNELS.executeRestore, async (event, dirPath: unknown, filesToRestore: unknown): Promise<BulkOperationResult> => {
    if (!isTrustedSender(event)) return { success: false, error: 'Untrusted sender', results: [] };
    const results: BulkOperationItemResult[] = [];
    const trashEntries = store.get('trashEntries', []);
    let plan: RestorePlanItem[] = [];
    try {
      const resolvedDir = resolveActiveDirectory(dirPath);
      plan = await buildRestorePlan(resolvedDir, filesToRestore, trashEntries);

      for (const { fileName, targetPath, entry } of plan) {
        await restoreTrashEntry(entry, targetPath);
        const entryIndex = trashEntries.indexOf(entry);
        if (entryIndex !== -1) trashEntries.splice(entryIndex, 1);
        store.set('trashEntries', trashEntries);
        results.push({ item: fileName, success: true });
      }
      return { success: true, results };
    } catch (err) {
      const failed = plan[results.length];
      if (failed) {
        results.push({ item: failed.fileName, success: false, error: getErrorMessage(err) });
      }
      console.error('An error occurred during restore:', err);
      return { success: false, error: getErrorMessage(err), results };
    }
  });

  ipcMain.handle(IPC_CHANNELS.getRenameHistory, (event) => {
    if (!isTrustedSender(event)) return [];
    return store.get('renameHistory', []);
  });

  ipcMain.handle(IPC_CHANNELS.clearRenameHistory, async (event) => {
    if (!isTrustedSender(event)) return { success: false, error: 'Untrusted sender' };
    try {
      const trashEntries = store.get('trashEntries', []);
      store.set('renameHistory', []);
      store.set('trashEntries', []);
      await Promise.all(trashEntries.map(entry =>
        fs.promises.rm(entry.trashPath, { recursive: true, force: true }).catch(err => {
          console.error('Failed to purge trash entry:', err);
        })
      ));
      return { success: true };
    } catch (err: unknown) {
      console.error('Failed to clear history:', err);
      return { success: false, error: getErrorMessage(err) };
    }
  });

  ipcMain.on(IPC_CHANNELS.openExternalLink, (event, url: unknown) => {
    if (!isTrustedSender(event)) return;
    openSafeExternalUrl(url);
  });
})
