import { app, BrowserWindow, ipcMain, dialog, shell } from 'electron'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import Store from 'electron-store'
import path from 'node:path'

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

interface RenameOperation {
  originalName: string
  newName: string
  timestamp?: string
}

interface StoreSchema {
  renameHistory: RenameOperation[]
}

// Initialize electron-store
const store = new Store<StoreSchema>({
  defaults: { renameHistory: [] }
})

// Log the path to the console for easy access
console.log('Electron-store data path:', store.path);

function getErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

function isSafeFileName(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && !value.includes('\0')
}

function resolveDirectoryPath(dirPath: unknown): string {
  if (typeof dirPath !== 'string' || dirPath.length === 0 || dirPath.includes('\0')) {
    throw new Error('Invalid directory path')
  }
  if (!path.isAbsolute(dirPath)) {
    throw new Error('Directory path must be absolute')
  }
  return path.resolve(dirPath)
}

/**
 * Resolves a file name against its parent directory and verifies that the
 * resulting path stays inside that directory (prevents path traversal).
 */
function resolveSafeChildPath(directory: string, fileName: string): string {
  const baseDir = path.resolve(directory)
  const targetPath = path.resolve(baseDir, fileName)
  const relativePath = path.relative(baseDir, targetPath)

  if (
    relativePath === '' ||
    relativePath === '..' ||
    relativePath.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relativePath)
  ) {
    throw new Error(`Invalid file name: ${fileName}`)
  }

  return targetPath
}

function parseRenameOperation(operation: unknown): RenameOperation {
  if (typeof operation !== 'object' || operation === null) {
    throw new Error('Invalid rename operation')
  }

  const record = operation as Record<string, unknown>
  const { originalName, newName } = record

  if (!isSafeFileName(originalName) || !isSafeFileName(newName)) {
    throw new Error('Invalid file name in rename operation')
  }

  return { originalName, newName }
}

function getSafeExternalUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.length === 0) return null

  try {
    const parsedUrl = new URL(value)
    if (parsedUrl.protocol !== 'https:') return null
    return parsedUrl.toString()
  } catch {
    return null
  }
}

function createWindow() {
  win = new BrowserWindow({
    icon: path.join(process.env.VITE_PUBLIC, 'mfm-icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
    },
  })

  // Test active push message to Renderer-process.
  win.webContents.on('did-finish-load', () => {
    win?.webContents.send('main-process-message', (new Date).toLocaleString())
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

  ipcMain.on('open-directory-dialog', (event) => {
    dialog.showOpenDialog({
      properties: ['openDirectory']
    }).then(result => {
      if (!result.canceled && result.filePaths.length > 0) {
        event.sender.send('directory-selected', result.filePaths[0]);
      }
    }).catch(err => {
      console.log(err);
    });
  });

  ipcMain.on('get-directory-contents', (event, dirPath: unknown) => {
    let resolvedDir: string;
    try {
      resolvedDir = resolveDirectoryPath(dirPath);
    } catch (err) {
      console.error('Invalid directory path:', err);
      event.sender.send('directory-contents', []);
      return;
    }

    fs.readdir(resolvedDir, { withFileTypes: true }, (err, dirents) => {
      if (err) {
        console.error("Failed to read directory:", err);
        event.sender.send('directory-contents', []);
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

      event.sender.send('directory-contents', fileList);
    });
  });

  ipcMain.on('execute-rename', async (event, dirPath: unknown, operations: unknown) => {
    try {
      const resolvedDir = resolveDirectoryPath(dirPath);
      if (!Array.isArray(operations)) {
        throw new Error('Invalid rename operations');
      }

      const currentHistory = store.get('renameHistory') || [];
      // Execute all operations sequentially
      for (const operation of operations) {
        const { originalName, newName } = parseRenameOperation(operation);
        const oldPath = resolveSafeChildPath(resolvedDir, originalName);
        const newPath = resolveSafeChildPath(resolvedDir, newName);
        await fs.promises.rename(oldPath, newPath);
        // Add the operation to the beginning of the history array
        currentHistory.unshift({ originalName, newName, timestamp: new Date().toISOString() });
      }
      // Save the updated history array
      store.set('renameHistory', currentHistory.slice(0, 1000)); // Limit history to 1000 entries
      event.sender.send('rename-complete', { success: true });
    } catch (err) {
      console.error('An error occurred during rename or history update:', err);
      event.sender.send('rename-complete', { success: false, error: getErrorMessage(err) });
    }
  });

  ipcMain.on('execute-delete', async (event, dirPath: unknown, filesToDelete: unknown) => {
    try {
      const resolvedDir = resolveDirectoryPath(dirPath);
      if (!Array.isArray(filesToDelete)) {
        throw new Error('Invalid file list');
      }

      for (const fileName of filesToDelete) {
        if (!isSafeFileName(fileName)) {
          throw new Error('Invalid file name');
        }
        const fullPath = resolveSafeChildPath(resolvedDir, fileName);
        await shell.trashItem(fullPath);
      }
      event.sender.send('rename-complete', { success: true }); // Re-use rename-complete to trigger refresh
    } catch (err) {
      console.error('An error occurred during delete:', err);
      event.sender.send('rename-complete', { success: false, error: getErrorMessage(err) });
    }
  });

  ipcMain.on('execute-restore', async (event, dirPath: unknown, filesToRestore: unknown) => {
    // NOTE: shell.trashItem does not have a native 'restore' function.
    // This is a simplified simulation. For a real restore, we would need to
    // manage our own "trash" folder or use platform-specific APIs.
    // For now, we'll just re-create an empty file to make it reappear in the list.
    try {
      const resolvedDir = resolveDirectoryPath(dirPath);
      if (!Array.isArray(filesToRestore)) {
        throw new Error('Invalid file list');
      }

      for (const fileName of filesToRestore) {
        if (!isSafeFileName(fileName)) {
          throw new Error('Invalid file name');
        }
        await fs.promises.writeFile(resolveSafeChildPath(resolvedDir, fileName), '');
      }
      event.sender.send('rename-complete', { success: true });
    } catch (err) {
      console.error('An error occurred during restore:', err);
      event.sender.send('rename-complete', { success: false, error: getErrorMessage(err) });
    }
  });

  ipcMain.handle('get-rename-history', () => {
    return store.get('renameHistory', []);
  });

  ipcMain.handle('clear-rename-history', () => {
    try {
      store.set('renameHistory', []);
      return { success: true };
    } catch (err: unknown) {
      console.error('Failed to clear history:', err);
      return { success: false, error: getErrorMessage(err) };
    }
  });

  ipcMain.on('open-external-link', (_event, url: unknown) => {
    const safeUrl = getSafeExternalUrl(url);
    if (!safeUrl) return;
    void shell.openExternal(safeUrl).catch(err => {
      console.error('Failed to open external link:', err);
    });
  });
})
