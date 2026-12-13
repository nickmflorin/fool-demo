import type { RunProfile } from './profiles.ts';
import type { AgentSource, ProfileBadge } from './render/context.ts';

/**
 * Defines what the menu can do.
 */
export type MenuAction = 'again' | 'mode' | 'mouse' | 'quit' | 'reset' | 'seed';

/**
 * Defines one line of the menu, and the letter that picks it.
 */
export interface MenuItem {
  action: MenuAction;
  does: string;
  key: string;
  label: string;
}

/**
 * Defines what the menu's lines depend on.
 */
export interface MenuSetting {
  /**
   * Whether the screen plays only the run the command line named.
   */
  isAlone: boolean;
  /**
   * Whether the terminal's mouse is on, or null where it reports none.
   */
  mouse: boolean | null;
  /**
   * The mode the menu switches to, or null where there is only one.
   */
  next: null | (ProfileBadge & { agents: AgentSource });
  profile: Pick<ProfileBadge, 'name'>;
}

const AgentWords = {
  live: 'real agents',
  recorded: 'recorded agents',
  scripted: 'simulated agents',
} as const satisfies Record<AgentSource, string>;

const GitHubWords = {
  real: 'real GitHub',
  simulated: 'simulated GitHub',
} as const satisfies Record<RunProfile['github'], string>;

const modeName = (profile: Pick<ProfileBadge, 'name'>): string => profile.name.toUpperCase();

/**
 * Defines what the menu asks before a line that cannot be taken back.
 */
export interface MenuQuestion {
  action: 'start-agents' | MenuAction;
  asks: string;
  /**
   * What a yes does, in a sentence under the question.
   */
  means: string;
  title: string;
  /**
   * The words after "Press Y to".
   */
  yes: string;
}

/**
 * Defines what the menu's question depends on.
 */
export interface MenuMoment {
  /**
   * Whether LIVE is rehearsed on a recording, with no repository behind it.
   */
  isRehearsal: boolean;
  /**
   * Whether either developer has been asked for something.
   */
  isUnderWay: boolean;
  /**
   * The repository real agents work on, as owner/name, which is looked up only where the question
   * names it.
   */
  originOf: () => null | string;
  profile: Pick<RunProfile, 'github'> & { agents: AgentSource };
  /**
   * Whether the mode the menu switches to puts its board back to the start as it opens.
   */
  resetsNext: boolean;
}

const repositoryName = (originOf: () => null | string): string =>
  originOf() ?? 'the real repository';

/**
 * Defines what is lost where the conversations are left, which real agents' pushed work is not.
 */
const Losses = {
  live: 'The agents stop now. What they already pushed stays on GitHub.',
  recorded: 'The recording stops now. No repository was touched.',
  scripted: 'What Nick and the Teammate are doing now will be lost.',
} as const satisfies Record<AgentSource, string>;

/**
 * Returns the question before a line that stops agents at work, or null where none are.
 */
const stopQuestion = (
  action: MenuAction,
  { isUnderWay, profile }: MenuMoment,
  then: string,
): MenuQuestion | null => {
  switch (profile.agents) {
    case 'live':
    case 'recorded':
      return isUnderWay
        ? {
            action,
            asks: `Stop the agents and ${then}?`,
            means: Losses[profile.agents],
            title: 'STOP THE AGENTS',
            yes: 'stop them',
          }
        : null;
    case 'scripted':
      return null;
  }
};

/**
 * Returns what to ask before a line of the menu acts, or null where it can simply act. A seed or a
 * reset of real GitHub, and every reset, also asks on its own screen.
 */
export const menuQuestion = (action: MenuAction, moment: MenuMoment): MenuQuestion | null => {
  switch (action) {
    case 'again':
      return moment.isUnderWay
        ? {
            action,
            asks: 'Start both conversations over?',
            means: Losses[moment.profile.agents],
            title: 'NEW CONVERSATIONS',
            yes: 'start over',
          }
        : null;
    case 'mode':
      return moment.resetsNext
        ? {
            action,
            asks: moment.isRehearsal
              ? 'Switch to LIVE and rehearse the reset?'
              : `Switch to LIVE and reset ${repositoryName(moment.originOf)}?`,
            means: moment.isRehearsal
              ? 'The steps play as they would for real. No repository is touched.'
              : 'It closes the demo’s pull requests and issues there, then files ten new issues.',
            title: 'SWITCH TO LIVE',
            yes: 'switch and reset',
          }
        : stopQuestion(action, moment, 'switch to DEV');
    case 'mouse':
      return null;
    case 'quit':
      return stopQuestion(action, moment, 'quit');
    case 'reset':
      return stopQuestion(action, moment, 'go on to the reset');
    case 'seed':
      switch (moment.profile.github) {
        case 'real':
          return stopQuestion(action, moment, 'go on to the seed');
        case 'simulated':
          return moment.isUnderWay
            ? {
                action,
                asks: 'Seed the demo and start both conversations over?',
                means: Losses[moment.profile.agents],
                title: 'SEED THE DEMO',
                yes: 'seed it',
              }
            : null;
      }
  }
};

/**
 * Returns the question before the first words reach real agents, or the recording that rehearses
 * them.
 */
export const startQuestion = ({
  isRehearsal,
  originOf,
}: Pick<MenuMoment, 'isRehearsal' | 'originOf'>): MenuQuestion => ({
  action: 'start-agents',
  asks: isRehearsal
    ? 'Start the recorded agents for Nick and the Teammate?'
    : `Start real agents for Nick and the Teammate on ${repositoryName(originOf)}?`,
  means: isRehearsal
    ? 'This is a rehearsal. No repository is touched.'
    : 'They will open real pull requests.',
  title: 'START THE AGENTS',
  yes: 'start them',
});

/**
 * Returns the menu's lines, in order.
 */
export const menuItems = (setting: MenuSetting): readonly MenuItem[] => [
  ...(setting.isAlone
    ? []
    : ([
        {
          action: 'again',
          does: 'both developers, with nothing asked of them yet',
          key: 'n',
          label: 'New conversations',
        },
        {
          action: 'seed',
          does: 'put the board in its starting state, then start new conversations',
          key: 's',
          label: 'Seed the demo',
        },
        {
          action: 'reset',
          does:
            'take away everything the demo made; it lists it and asks first, ' +
            'then start new conversations',
          key: 'r',
          label: 'Reset the demo',
        },
        ...(setting.next === null
          ? []
          : [
              {
                action: 'mode',
                does:
                  `switch to ${modeName(setting.next)}: ${AgentWords[setting.next.agents]} ` +
                  `on ${GitHubWords[setting.next.github]}`,
                key: 'd',
                label: `Mode: ${modeName(setting.profile)}`,
              } as const,
            ]),
      ] satisfies MenuItem[])),
  ...(setting.mouse === null
    ? []
    : ([
        {
          action: 'mouse',
          does: setting.mouse
            ? 'turn it off to select text without holding ⌥'
            : 'turn it on to click panels and scroll',
          key: 'm',
          label: `Mouse: ${setting.mouse ? 'on' : 'off'}`,
        },
      ] satisfies MenuItem[])),
  { action: 'quit', does: 'leave Mission Control', key: 'q', label: 'Quit' },
];

/**
 * Returns the mode after the active one, or null where there is no other.
 */
export const nextMode = (
  profiles: readonly RunProfile[],
  active: RunProfile,
): null | RunProfile => {
  const index = profiles.findIndex(({ name }) => name === active.name);
  const next = profiles.at((index + 1) % profiles.length);
  return next === undefined || next.name === active.name ? null : next;
};
