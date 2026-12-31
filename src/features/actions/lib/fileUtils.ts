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

function isDigitCode(code: number): boolean {
  return code >= 48 && code <= 57;
}

function isWordCharCode(code: number): boolean {
  return (
    (code >= 48 && code <= 57) || // 0-9
    (code >= 65 && code <= 90) || // A-Z
    (code >= 97 && code <= 122) || // a-z
    code === 95 // _
  );
}

// Matches the exact set of characters covered by the ECMAScript \s class.
function isWhitespaceCode(code: number): boolean {
  return (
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

interface ParsedNumericFileName {
  prefix: string;
  numberString: string;
  suffix: string;
}

/**
 * Splits a file name around its last contiguous ASCII digit sequence:
 * prefix + number + suffix. Returns null when there is no digit sequence,
 * or when the whole name is numeric.
 */
function parseNumericFileName(fileName: string): ParsedNumericFileName | null {
  let lastDigitIndex = -1;
  for (let i = fileName.length - 1; i >= 0; i--) {
    if (isDigitCode(fileName.charCodeAt(i))) {
      lastDigitIndex = i;
      break;
    }
  }

  if (lastDigitIndex === -1) return null;

  let numberStart = lastDigitIndex;
  while (numberStart > 0 && isDigitCode(fileName.charCodeAt(numberStart - 1))) {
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

/**
 * Removes one trailing duplicate marker ("_1", "_copy", " (2)", etc.)
 * from the base name, keeping at least one character in the prefix.
 */
function stripDuplicateSuffix(baseName: string): string {
  const length = baseName.length;

  if (length > 5 && baseName.endsWith('_copy')) {
    return baseName.slice(0, length - 5);
  }

  let digitStart = length;
  while (digitStart > 0 && isDigitCode(baseName.charCodeAt(digitStart - 1))) {
    digitStart--;
  }
  if (
    digitStart < length &&
    digitStart >= 2 &&
    baseName.charCodeAt(digitStart - 1) === 95 // _
  ) {
    return baseName.slice(0, digitStart - 1);
  }

  if (baseName.charCodeAt(length - 1) === 41) { // )
    const openIndex = baseName.lastIndexOf('(');
    if (openIndex !== -1 && openIndex <= length - 3) {
      let allDigits = true;
      for (let i = openIndex + 1; i < length - 1; i++) {
        if (!isDigitCode(baseName.charCodeAt(i))) {
          allDigits = false;
          break;
        }
      }

      if (allDigits) {
        let suffixStart = openIndex;
        while (suffixStart > 1 && isWhitespaceCode(baseName.charCodeAt(suffixStart - 1))) {
          suffixStart--;
        }
        if (suffixStart >= 1 && suffixStart <= openIndex) {
          return baseName.slice(0, suffixStart);
        }
      }
    }
  }

  return baseName;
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

  for (let i = lastDotIndex + 1; i < fileName.length; i++) {
    if (!isWordCharCode(fileName.charCodeAt(i))) {
      return null;
    }
  }

  const extension = fileName.slice(lastDotIndex);
  const baseName = stripDuplicateSuffix(fileName.slice(0, lastDotIndex));

  return {
    baseName,
    extension,
    fullBaseName: baseName + extension,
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
  const detectedSequences = new Map<string, {
    numbers: Set<number>;
    originalPrefix: string;
    originalSuffix: string;
    paddingLength: number;
  }>();

  for (const fileName of fileNames) {
    const parsed = parseNumericFileName(fileName);
    if (!parsed) continue;

    const { prefix, numberString, suffix } = parsed;
    const number = Number.parseInt(numberString, 10);
    const paddingLength = numberString.length;

    // Create a unique key for the sequence based on prefix, suffix, and number padding length.
    // This separates sequences like `file1.txt` from `file01.txt`.
    const sequenceKey = `${prefix}___${suffix}___${paddingLength}`;

    let sequence = detectedSequences.get(sequenceKey);
    if (!sequence) {
      sequence = {
        numbers: new Set<number>(),
        originalPrefix: prefix,
        originalSuffix: suffix,
        paddingLength,
      };
      detectedSequences.set(sequenceKey, sequence);
    }
    sequence.numbers.add(number);
  }

  const results: MissingSequence[] = [];

  for (const { numbers, originalPrefix, originalSuffix, paddingLength } of detectedSequences.values()) {
    const sortedNumbers = Array.from(numbers).sort((a, b) => a - b);

    if (sortedNumbers.length > 1) { // Need at least two numbers to infer a sequence
      const minNumber = sortedNumbers[0];
      const maxNumber = sortedNumbers[sortedNumbers.length - 1];
      const missingNumbers: number[] = [];

      for (let i = minNumber; i <= maxNumber; i++) {
        if (!numbers.has(i)) {
          missingNumbers.push(i);
        }
      }

      if (missingNumbers.length > 0) {
        // Reconstruct a representative format string for display
        const exampleNumber = sortedNumbers[0];
        const formattedExampleNumber = String(exampleNumber).padStart(paddingLength, '0');
        const originalFormat = `${originalPrefix}${formattedExampleNumber}${originalSuffix}`;

        results.push({
          prefix: originalPrefix,
          suffix: originalSuffix,
          missingNumbers,
          minNumber,
          maxNumber,
          originalFormat,
          paddingLength,
        });
      }
    }
  }
  return results;
}
