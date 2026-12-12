/**
 * A 3x5 pixel font drawn two pixels to a cell with half blocks, so a digit is three cells wide and three rows tall.
 */
const Font: Record<string, string[]> = {
  ' ': ['0', '0', '0', '0', '0'],
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '001', '001', '001'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'],
  ',': ['0', '0', '0', '1', '1'],
  '.': ['0', '0', '0', '0', '1'],
  k: ['100', '101', '110', '101', '101'],
  M: ['10001', '11011', '10101', '10001', '10001'],
};

export const BigRows = 3;

const cell = (top: boolean, bottom: boolean): string =>
  top && bottom ? '█' : top ? '▀' : bottom ? '▄' : ' ';

export const bigDigits = (text: string): string[] => {
  const rows = ['', '', ''];
  Array.from(text).forEach((ch, index) => {
    const glyph = Font[ch] ?? Font[' ']!;
    const width = glyph[0]!.length;
    for (let row = 0; row < BigRows; row += 1) {
      if (index > 0) {
        rows[row] += ' ';
      }
      for (let column = 0; column < width; column += 1) {
        rows[row] += cell(glyph[row * 2]![column] === '1', glyph[row * 2 + 1]?.[column] === '1');
      }
    }
  });
  return rows;
};

export const bigDigitsWidth = (text: string): number =>
  Array.from(text).reduce(
    (sum, ch, index) => sum + (Font[ch] ?? Font[' ']!)[0]!.length + (index > 0 ? 1 : 0),
    0,
  );
