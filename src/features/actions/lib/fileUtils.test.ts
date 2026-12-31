import { describe, expect, it } from 'vitest';
import { detectMissingFiles, getDuplicateFileParts } from './fileUtils';

describe('detectMissingFiles', () => {
  it('detects gaps in a padded numeric sequence', () => {
    expect(detectMissingFiles(['image_001.png', 'image_003.png', 'image_005.png'])).toEqual([
      {
        prefix: 'image_',
        suffix: '.png',
        missingNumbers: [2, 4],
        minNumber: 1,
        maxNumber: 5,
        originalFormat: 'image_001.png',
        paddingLength: 3,
      },
    ]);
  });

  it('keeps sequences with different padding separate', () => {
    const result = detectMissingFiles(['file1.txt', 'file3.txt', 'file01.txt', 'file03.txt']);
    expect(result).toHaveLength(2);
    expect(result.map(sequence => sequence.paddingLength).sort()).toEqual([1, 2]);
    expect(result.every(sequence => sequence.missingNumbers.length === 1)).toBe(true);
  });

  it('ignores names without numbers and names that are only numbers', () => {
    expect(detectMissingFiles(['readme.txt', '123', '125', 'file_1.txt', 'file_2.txt'])).toEqual([]);
  });

  it('captures the last digit run in a file name', () => {
    expect(detectMissingFiles(['file1a2.txt', 'file1a4.txt'])).toEqual([
      {
        prefix: 'file1a',
        suffix: '.txt',
        missingNumbers: [3],
        minNumber: 2,
        maxNumber: 4,
        originalFormat: 'file1a2.txt',
        paddingLength: 1,
      },
    ]);
  });

  it('returns an empty list when there are no gaps', () => {
    expect(detectMissingFiles(['doc (10).pdf', 'doc (11).pdf', 'doc (12).pdf'])).toEqual([]);
  });
});

describe('getDuplicateFileParts', () => {
  it.each([
    ['file_1.txt', 'file', '.txt'],
    ['file_copy.txt', 'file', '.txt'],
    ['file (2).txt', 'file', '.txt'],
    ['file   (2).txt', 'file', '.txt'],
    ['file_1_copy.txt', 'file_1', '.txt'],
    ['report.tar.gz', 'report.tar', '.gz'],
    ['_copy.txt', '_copy', '.txt'],
    ['(1).txt', '(1)', '.txt'],
    ['file (x).txt', 'file (x)', '.txt'],
  ])('parses %s', (fileName, baseName, extension) => {
    expect(getDuplicateFileParts(fileName)).toEqual({
      baseName,
      extension,
      fullBaseName: `${baseName}${extension}`,
    });
  });

  it.each(['file', '.gitignore', 'file.', 'file.bad-ext'])('returns null for %s', fileName => {
    expect(getDuplicateFileParts(fileName)).toBeNull();
  });
});
