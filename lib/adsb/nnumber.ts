// US tail numbers map to ICAO hex codes by a fixed FAA numbering scheme starting at a00001:
// each number is followed by its letter suffixes, then by the numbers that extend it by a digit.

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // no I or O
const FIRST_HEX = 0xa00001;

/** Codes used by the letter suffixes: none, one letter, or two letters */
const SUFFIXES = 1 + 24 * 25;
/** Codes used by everything starting with 1, 2, 3 or 4 digits */
const BLOCKS = [101711, 10111, 951, 35];

/** Position of a suffix ("", "A", "AB") among all suffixes */
function suffixOffset(suffix: string): number {
  if (!suffix) return 0;
  const first = 1 + LETTERS.indexOf(suffix[0]) * 25;
  return suffix.length === 1 ? first : first + 1 + LETTERS.indexOf(suffix[1]);
}

/** "N12345" -> "a061d9" */
export function tailNumberToHex(tail: string): string {
  const match = /^N([1-9]\d{0,4})([A-HJ-NP-Z]{0,2})$/.exec(tail.trim().toUpperCase());
  if (!match || match[1].length + match[2].length > 5) {
    throw new Error(`Not a US tail number: ${tail}`);
  }
  const [, digits, suffix] = match;

  let offset = (Number(digits[0]) - 1) * BLOCKS[0];
  for (let i = 1; i < digits.length; i++) {
    // Skip the shorter number's own suffixes, then the lower digits before this one.
    // Four digits leave room for only one letter; five digits for none.
    const own = i === 4 ? 1 + 24 : SUFFIXES;
    offset += own + Number(digits[i]) * (i === 4 ? 1 : BLOCKS[i]);
  }
  offset += digits.length === 4 && suffix ? 1 + LETTERS.indexOf(suffix) : suffixOffset(suffix);
  return (FIRST_HEX + offset).toString(16);
}
