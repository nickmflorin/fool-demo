/**
 * Defines the seconds each character takes to type, about fourteen a second.
 */
const CharacterSeconds = 1 / 14;

/**
 * Defines the extra seconds a typist pauses after a mark of punctuation.
 */
const PauseSeconds: Readonly<Record<string, number>> = {
  ',': 0.28,
  '.': 0.35,
  ':': 0.28,
  ';': 0.28,
};

/**
 * Defines how far each character's time strays from the mean, in turn, so the pace reads as a
 * person's and a retake types the same way.
 */
const Rhythm: readonly number[] = [0.7, 1.1, 0.8, 1.4, 0.9, 0.75, 1.25, 1, 1.15, 0.85, 1.2, 0.9];

const secondsFor = (character: string, index: number): number =>
  CharacterSeconds * (Rhythm.at(index % Rhythm.length) ?? 1) * (character === ' ' ? 1.3 : 1) +
  (PauseSeconds[character] ?? 0);

/**
 * Returns the part of a prompt on screen once it has been typing for `elapsed` seconds.
 */
export const typedPart = (text: string, elapsed: number): string => {
  let spent = 0;
  let shown = '';
  for (const [index, character] of Array.from(text).entries()) {
    if (spent > elapsed) {
      break;
    }
    shown += character;
    spent += secondsFor(character, index);
  }
  return shown;
};

/**
 * Counts the seconds a prompt takes to type out whole.
 */
const typingSeconds = (text: string): number =>
  Array.from(text).reduce((sum, character, index) => sum + secondsFor(character, index), 0);

/**
 * Defines how long a prompt typed whole stands in the input before it is sent.
 */
const SendSeconds = 0.5;

/**
 * Counts the seconds from a prompt's first letter to its sending.
 */
export const promptSeconds = (text: string): number => typingSeconds(text) + SendSeconds;
