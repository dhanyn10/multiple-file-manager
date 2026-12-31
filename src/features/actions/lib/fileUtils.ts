export interface MissingSequence {
  prefix: string;
  suffix: string;
  missingNumbers: number[];
  minNumber: number;
  maxNumber: number;
  originalFormat: string; // To help reconstruct the missing file names
  paddingLength: number;
}

export interface DuplicateFileParts {
  baseName: string;
  extension: string;
  fullBaseName: string;
}

interface ParsedNumericFileName {
  prefix: string;
  numberString: string;
  suffix: string;
}

interface DetectedSequence {
  numbers: Set<number>;
  originalPrefix: string;
  originalSuffix: string;
  paddingLength: number;
}

function isDigitCode(code: number | undefined): boolean {
  return code !== undefined && code >= 48 && code <= 57;
}

function isWordCharCode(code: number | undefined): boolean {
  return code !== undefined && (
    (code >= 48 && code <= 57) || // 0-9
    (code >= 65 && code <= 90) || // A-Z
    (code >= 97 && code <= 122) || // a-z
    code === 95 // _
  );
}

// Matches the exact set of characters covered by the ECMAScript \s class.
function isWhitespaceCode(code: number | undefined): boolean {
  return code !== undefined && (
    (code >= 0x09 && code <= 0x0d) ||
    code === 0x20 ||
    code === 0xa0 ||
    code === 0x1680 ||
    (code >= 0x2000 && code <= 0x200a) ||
    code === 0x2028 ||
    code === 0x2029 ||
    code === 0x202f ||
    code === 0x205f ||
    code === 0x3000 ||
    code === 0xfeff
  );
}

function findTrailingDigitStart(value: string): number {
  let digitStart = value.length;
  while (digitStart > 0 && isDigitCode(value.codePointAt(digitStart - 1))) {
    digitStart--;
  }
  return digitStart;
}

/**
 * Splits a file name around its last contiguous ASCII digit sequence:
 * prefix + number + suffix. Returns null when there is no digit sequence,
 * or when the whole name is numeric.
 */
function parseNumericFileName(fileName: string): ParsedNumericFileName | null {
  let lastDigitIndex = -1;
  for (let i = fileName.length - 1; i >= 0; i--) {
    if (isDigitCode(fileName.codePointAt(i))) {
      lastDigitIndex = i;
      break;
    }
  }

  if (lastDigitIndex === -1) return null;

  let numberStart = lastDigitIndex;
  while (numberStart > 0 && isDigitCode(fileName.codePointAt(numberStart - 1))) {
    numberStart--;
  }

  // Exclude names made only of digits.
  if (numberStart === 0 && lastDigitIndex === fileName.length - 1) {
    return null;
  }

  return {
    prefix: fileName.slice(0, numberStart),
    numberString: fileName.slice(numberStart, lastDigitIndex + 1),
    suffix: fileName.slice(lastDigitIndex + 1),
  };
}

function stripCopySuffix(baseName: string): string | null {
  const marker = '_copy';
  if (baseName.length <= marker.length || !baseName.endsWith(marker)) {
    return null;
  }
  return baseName.slice(0, baseName.length - marker.length);
}

function stripNumericSuffix(baseName: string): string | null {
  const digitStart = findTrailingDigitStart(baseName);
  if (digitStart === baseName.length || digitStart < 2) {
    return null;
  }
  if (baseName.codePointAt(digitStart - 1) !== 95) { // _
    return null;
  }
  return baseName.slice(0, digitStart - 1);
}

function findOpenParenForSuffix(baseName: string): number {
  const length = baseName.length;
  if (baseName.codePointAt(length - 1) !== 41) { // )
    return -1;
  }

  const openIndex = baseName.lastIndexOf('(');
  if (openIndex === -1 || openIndex > length - 3) {
    return -1;
  }

  for (let i = openIndex + 1; i < length - 1; i++) {
    if (!isDigitCode(baseName.codePointAt(i))) {
      return -1;
    }
  }
  return openIndex;
}

function findParenthesizedSuffixStart(baseName: string, openIndex: number): number {
  let suffixStart = openIndex;
  while (suffixStart > 1 && isWhitespaceCode(baseName.codePointAt(suffixStart - 1))) {
    suffixStart--;
  }
  if (suffixStart < 1 || suffixStart > openIndex) {
    return -1;
  }
  return suffixStart;
}

function stripParenthesizedSuffix(baseName: string): string | null {
  const openIndex = findOpenParenForSuffix(baseName);
  if (openIndex === -1) return null;

  const suffixStart = findParenthesizedSuffixStart(baseName, openIndex);
  if (suffixStart === -1) return null;

  return baseName.slice(0, suffixStart);
}

/**
 * Removes one trailing duplicate marker ("_1", "_copy", " (2)", etc.)
 * from the base name, keeping at least one character in the prefix.
 */
function stripDuplicateSuffix(baseName: string): string {
  return stripCopySuffix(baseName)
    ?? stripNumericSuffix(baseName)
    ?? stripParenthesizedSuffix(baseName)
    ?? baseName;
}

function hasValidExtension(fileName: string, lastDotIndex: number): boolean {
  for (let i = lastDotIndex + 1; i < fileName.length; i++) {
    if (!isWordCharCode(fileName.codePointAt(i))) {
      return false;
    }
  }
  return true;
}

/**
 * Parses a file name into its base name and extension, stripping one
 * duplicate marker from the base name. Returns null when the name has no
 * valid extension (a dot followed by one or more word characters).
 */
export function getDuplicateFileParts(fileName: string): DuplicateFileParts | null {
  const lastDotIndex = fileName.lastIndexOf('.');
  if (lastDotIndex <= 0 || lastDotIndex === fileName.length - 1) {
    return null;
  }
  if (!hasValidExtension(fileName, lastDotIndex)) {
    return null;
  }

  const extension = fileName.slice(lastDotIndex);
  const baseName = stripDuplicateSuffix(fileName.slice(0, lastDotIndex));

  return {
    baseName,
    extension,
    fullBaseName: baseName + extension,
  };
}

function addFileToSequences(sequences: Map<string, DetectedSequence>, fileName: string): void {
  const parsed = parseNumericFileName(fileName);
  if (!parsed) return;

  const { prefix, numberString, suffix } = parsed;
  const paddingLength = numberString.length;
  const sequenceKey = `${prefix}___${suffix}___${paddingLength}`;

  let sequence = sequences.get(sequenceKey);
  if (!sequence) {
    sequence = {
      numbers: new Set<number>(),
      originalPrefix: prefix,
      originalSuffix: suffix,
      paddingLength,
    };
    sequences.set(sequenceKey, sequence);
  }
  sequence.numbers.add(Number.parseInt(numberString, 10));
}

function buildMissingSequence(sequence: DetectedSequence): MissingSequence | null {
  const { numbers, originalPrefix, originalSuffix, paddingLength } = sequence;
  if (numbers.size < 2) return null;

  const sortedNumbers = Array.from(numbers).sort((a, b) => a - b);
  const minNumber = sortedNumbers[0];
  const maxNumber = sortedNumbers[sortedNumbers.length - 1];
  const missingNumbers: number[] = [];

  for (let i = minNumber; i <= maxNumber; i++) {
    if (!numbers.has(i)) {
      missingNumbers.push(i);
    }
  }

  if (missingNumbers.length === 0) return null;

  const formattedExampleNumber = String(sortedNumbers[0]).padStart(paddingLength, '0');
  return {
    prefix: originalPrefix,
    suffix: originalSuffix,
    missingNumbers,
    minNumber,
    maxNumber,
    originalFormat: `${originalPrefix}${formattedExampleNumber}${originalSuffix}`,
    paddingLength,
  };
}

/**
 * Detects missing numerical sequences in a list of file names.
 * It looks for patterns like "file1.txt", "image_005.jpg", "document (10).pdf".
 *
 * @param fileNames An array of file names (strings).
 * @returns An array of MissingSequence objects, each describing a detected gap.
 */
export function detectMissingFiles(fileNames: string[]): MissingSequence[] {
  const detectedSequences = new Map<string, DetectedSequence>();
  for (const fileName of fileNames) {
    addFileToSequences(detectedSequences, fileName);
  }

  const results: MissingSequence[] = [];
  for (const sequence of detectedSequences.values()) {
    const missingSequence = buildMissingSequence(sequence);
    if (missingSequence) {
      results.push(missingSequence);
    }
  }
  return results;
}
