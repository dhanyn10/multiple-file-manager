import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  getErrorMessage,
  getSafeExternalUrl,
  isSafeFileName,
  parseRenameOperation,
  resolveDirectoryPath,
  resolveSafeChildPath,
} from './security';

describe('filesystem security helpers', () => {
  const baseDir = path.resolve('test-workspace', 'base');

  it('resolves absolute directory paths only', () => {
    expect(resolveDirectoryPath(baseDir)).toBe(baseDir);
    expect(() => resolveDirectoryPath('relative/path')).toThrow('Directory path must be absolute');
    expect(() => resolveDirectoryPath('')).toThrow('Invalid directory path');
    expect(() => resolveDirectoryPath(null)).toThrow('Invalid directory path');
    expect(() => resolveDirectoryPath(`${baseDir}\0`)).toThrow('Invalid directory path');
    const traversalPath = `${baseDir}${path.sep}..${path.sep}${path.basename(baseDir)}`;
    expect(() => resolveDirectoryPath(traversalPath)).toThrow('Directory path must not contain traversal segments');
  });

  it('keeps child paths inside the directory', () => {
    expect(resolveSafeChildPath(baseDir, 'file.txt')).toBe(path.join(baseDir, 'file.txt'));
    expect(resolveSafeChildPath(baseDir, path.join('nested', 'file.txt'))).toBe(
      path.join(baseDir, 'nested', 'file.txt'),
    );

    expect(() => resolveSafeChildPath(baseDir, '../outside.txt')).toThrow('Invalid file name');
    expect(() => resolveSafeChildPath(baseDir, '..')).toThrow('Invalid file name');
    expect(() => resolveSafeChildPath(baseDir, '.')).toThrow('Invalid file name');
    expect(() => resolveSafeChildPath(baseDir, path.resolve('test-workspace', 'outside.txt'))).toThrow(
      'Invalid file name',
    );
  });

  it('validates file names', () => {
    expect(isSafeFileName('file.txt')).toBe(true);
    expect(isSafeFileName('')).toBe(false);
    expect(isSafeFileName('bad\0name')).toBe(false);
    expect(isSafeFileName(123)).toBe(false);
    expect(isSafeFileName(null)).toBe(false);
  });

  it('parses and sanitizes rename operations', () => {
    expect(parseRenameOperation({ originalName: 'a.txt', newName: 'b.txt', extra: true })).toEqual({
      originalName: 'a.txt',
      newName: 'b.txt',
    });

    expect(() => parseRenameOperation(null)).toThrow('Invalid rename operation');
    expect(() => parseRenameOperation({ originalName: 'a.txt' })).toThrow(
      'Invalid file name in rename operation',
    );
    expect(() => parseRenameOperation({ originalName: '', newName: 'b.txt' })).toThrow(
      'Invalid file name in rename operation',
    );
  });

  it('extracts safe https external URLs only', () => {
    expect(getSafeExternalUrl('https://github.com/dhanyn10/multiple-file-manager')).toBe(
      'https://github.com/dhanyn10/multiple-file-manager',
    );
    expect(getSafeExternalUrl('http://example.com')).toBeNull();
    expect(getSafeExternalUrl('file:///etc/passwd')).toBeNull();
    expect(getSafeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(getSafeExternalUrl('not a url')).toBeNull();
    expect(getSafeExternalUrl(123)).toBeNull();
  });

  it('normalizes error messages', () => {
    expect(getErrorMessage(new Error('failed'))).toBe('failed');
    expect(getErrorMessage('plain error')).toBe('plain error');
  });
});
