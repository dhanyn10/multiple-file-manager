import path from 'node:path'
import type { RenameOperation } from '../../src/shared/types'

export type { RenameOperation } from '../../src/shared/types'

export function getErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

export function isSafeFileName(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && !value.includes('\0')
}

export function resolveDirectoryPath(dirPath: unknown): string {
  if (typeof dirPath !== 'string' || dirPath.length === 0 || dirPath.includes('\0')) {
    throw new TypeError('Invalid directory path')
  }
  if (!path.isAbsolute(dirPath)) {
    throw new TypeError('Directory path must be absolute')
  }
  if (dirPath.split('\\').join('/').split('/').includes('..')) {
    throw new Error('Directory path must not contain traversal segments')
  }
  return path.resolve(dirPath)
}

/**
 * Resolves a file name against its parent directory and verifies that the
 * resulting path stays inside that directory (prevents path traversal).
 */
export function resolveSafeChildPath(directory: string, fileName: string): string {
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

export function parseRenameOperation(operation: unknown): RenameOperation {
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

export function getSafeExternalUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.length === 0) return null

  try {
    const parsedUrl = new URL(value)
    if (parsedUrl.protocol !== 'https:') return null
    return parsedUrl.toString()
  } catch {
    return null
  }
}
