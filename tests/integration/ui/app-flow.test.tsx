// @vitest-environment jsdom
import path from 'node:path';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../../src/app/App';
import { useActionStore } from '../../../src/features/actions';
import type { BulkOperationResult, MfmApi } from '../../../src/shared/ipc/contract';
import type { FileEntry, RenameOperation } from '../../../src/shared/types';

function createMfmMock() {
  const directorySelectedListeners = new Set<(selectedPath: string) => void>();
  const directoryContentsListeners = new Set<(files: FileEntry[]) => void>();

  const successResult = (items: string[], target?: (item: string) => string): BulkOperationResult => ({
    success: true,
    results: items.map(item => ({
      item,
      target: target ? target(item) : undefined,
      success: true,
    })),
  });

  const rename = vi.fn(async (_dirPath: string, operations: RenameOperation[]) =>
    successResult(operations.map(op => op.originalName), item => {
      const operation = operations.find(op => op.originalName === item);
      return operation?.newName ?? item;
    }),
  );
  const deleteFiles = vi.fn(async (_dirPath: string, fileNames: string[]) => successResult(fileNames));
  const restore = vi.fn(async (_dirPath: string, fileNames: string[]) => successResult(fileNames));
  const getRenameHistory = vi.fn(async (): Promise<RenameOperation[]> => []);
  const clearRenameHistory = vi.fn(async () => ({ success: true }));

  const api: MfmApi = {
    files: {
      openDirectoryDialog: vi.fn(),
      getDirectoryContents: vi.fn(),
      onDirectorySelected: (callback) => {
        directorySelectedListeners.add(callback);
        return () => directorySelectedListeners.delete(callback);
      },
      onDirectoryContents: (callback) => {
        directoryContentsListeners.add(callback);
        return () => directoryContentsListeners.delete(callback);
      },
    },
    actions: { rename, deleteFiles, restore },
    history: { getRenameHistory, clearRenameHistory },
    system: {
      openExternalLink: vi.fn(),
      onMainProcessMessage: vi.fn(() => () => {}),
    },
  };

  return {
    api,
    emitDirectorySelected: (selectedPath: string) => {
      directorySelectedListeners.forEach(listener => listener(selectedPath));
    },
    emitDirectoryContents: (files: FileEntry[]) => {
      directoryContentsListeners.forEach(listener => listener(files));
    },
  };
}

class MockIntersectionObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
  takeRecords = () => [];
  root = null;
  rootMargin = '';
  thresholds = [];
}

describe('App UI integration', () => {
  const directory = path.resolve('test-directory');
  let mfm: ReturnType<typeof createMfmMock>;

  beforeEach(() => {
    useActionStore.getState().resetActionState();
    mfm = createMfmMock();
    Object.defineProperty(window, 'mfm', { value: mfm.api, configurable: true });
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  async function openDirectoryWithFiles(files: FileEntry[]) {
    const user = userEvent.setup();
    render(<App />);
    act(() => {
      mfm.emitDirectorySelected(directory);
    });
    expect(mfm.api.files.getDirectoryContents).toHaveBeenCalledWith(directory);
    act(() => {
      mfm.emitDirectoryContents(files);
    });
    return user;
  }

  it('selects files, previews duplicates, executes delete, and refreshes the list', async () => {
    const user = await openDirectoryWithFiles([
      { name: 'alpha.txt', isDirectory: false },
      { name: 'alpha_copy.txt', isDirectory: false },
    ]);

    await user.click(screen.getByRole('button', { name: 'alpha.txt' }));
    await user.click(screen.getByRole('button', { name: 'alpha_copy.txt' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: '-- Select Action --' }));
    await user.click(screen.getByRole('button', { name: 'Delete Duplicates' }));
    const executeDeleteButtons = screen.getAllByRole('button', { name: 'Delete Duplicates' });
    await user.click(executeDeleteButtons[executeDeleteButtons.length - 1]);

    await waitFor(() => {
      expect(mfm.api.actions.deleteFiles).toHaveBeenCalledWith(
        directory,
        ['alpha_copy.txt'],
      );
    });

    act(() => {
      mfm.emitDirectoryContents([{ name: 'alpha.txt', isDirectory: false }]);
    });
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'alpha_copy.txt' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'alpha.txt' })).toBeInTheDocument();
    });
  });

  it('shows an error toast and keeps the dialog open when an operation fails', async () => {
    vi.mocked(mfm.api.actions.deleteFiles).mockResolvedValueOnce({
      success: false,
      error: 'Disk full',
      results: [],
    });
    const user = await openDirectoryWithFiles([
      { name: 'alpha.txt', isDirectory: false },
      { name: 'alpha_copy.txt', isDirectory: false },
    ]);

    await user.click(screen.getByRole('button', { name: 'alpha.txt' }));
    await user.click(screen.getByRole('button', { name: 'alpha_copy.txt' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: '-- Select Action --' }));
    await user.click(screen.getByRole('button', { name: 'Delete Duplicates' }));
    const executeDeleteButtons = screen.getAllByRole('button', { name: 'Delete Duplicates' });
    await user.click(executeDeleteButtons[executeDeleteButtons.length - 1]);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Delete failed: Disk full');
    expect(screen.getByRole('heading', { name: 'Actions' })).toBeInTheDocument();
  });
});
