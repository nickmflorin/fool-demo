export const lineStartsOf = (text: string): number[] => {
  const starts = [0];
  for (let position = 0; position < text.length; position++) {
    if (text[position] === '\n') {
      starts.push(position + 1);
    }
  }
  return starts;
};

export const lineOf = (starts: readonly number[], position: number): number => {
  let low = 0;
  let high = starts.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (starts[middle] <= position) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }
  return low;
};
