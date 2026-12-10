import { ContinuationLine } from './constants.mts';

export const firstListOf = (body: string): string[] => {
  const lines = body.split('\n');
  const start = lines.findIndex(line => line.startsWith('- '));
  if (start === -1) {
    return [];
  }
  const list: string[] = [];
  let items = 0;
  for (const line of lines.slice(start)) {
    if (line.startsWith('- ')) {
      items += 1;
      if (items > 8) {
        break;
      }
      list.push(line);
    } else if (ContinuationLine.test(line)) {
      list.push(line);
    } else {
      break;
    }
  }
  return list;
};
