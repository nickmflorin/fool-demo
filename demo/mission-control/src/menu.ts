import type { RunProfile } from './profiles.ts';

/**
 * Defines what the menu can do.
 */
export type MenuAction = 'again' | 'mode' | 'mouse' | 'quit' | 'reset' | 'seed' | 'start-agents';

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
  next: null | RunProfile;
  profile: RunProfile;
  /**
   * Whether this screen can start live agents, rather than only follow a run's log.
   */
  startsAgents: boolean;
}

const AgentWords = {
  live: 'real agents',
  scripted: 'simulated agents',
} as const satisfies Record<RunProfile['agents'], string>;

const GitHubWords = {
  real: 'real GitHub',
  simulated: 'simulated GitHub',
} as const satisfies Record<RunProfile['github'], string>;

const modeName = (profile: RunProfile): string => profile.name.toUpperCase();

const startItems = ({ profile, startsAgents }: MenuSetting): MenuItem[] => {
  switch (profile.agents) {
    case 'live':
      return startsAgents
        ? [
            {
              action: 'start-agents',
              does: 'they work on real GitHub, and the panels follow them',
              key: 'a',
              label: 'Start the agents',
            },
          ]
        : [];
    case 'scripted':
      return [
        {
          action: 'again',
          does: 'both developers, with nothing asked of them yet',
          key: 'n',
          label: 'New conversations',
        },
      ];
  }
};

const startsOver = ({ profile }: MenuSetting): '' | ', then start new conversations' => {
  switch (profile.agents) {
    case 'live':
      return '';
    case 'scripted':
      return ', then start new conversations';
  }
};

/**
 * Defines what the menu asks before a line that cannot be taken back.
 */
export interface MenuQuestion {
  action: MenuAction;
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
 * Returns what to ask before a line of the menu acts, or null where it can simply act. A seed or a
 * reset of real GitHub, and every reset, asks on its own screen.
 *
 * @param {boolean} isUnderWay Whether either developer has been asked for something.
 * @param {() => null | string} originOf Returns the repository real agents would work on, as
 *   owner/name; it is called only where the question names it.
 */
export const menuQuestion = (
  action: MenuAction,
  github: RunProfile['github'],
  isUnderWay: boolean,
  originOf: () => null | string,
): MenuQuestion | null => {
  const lost = 'What Nick and the Teammate are doing now will be lost.';
  switch (action) {
    case 'again':
      return isUnderWay
        ? {
            action,
            asks: 'Start both conversations over?',
            means: lost,
            title: 'NEW CONVERSATIONS',
            yes: 'start over',
          }
        : null;
    case 'mode':
    case 'mouse':
    case 'quit':
    case 'reset':
      return null;
    case 'seed':
      switch (github) {
        case 'real':
          return null;
        case 'simulated':
          return isUnderWay
            ? {
                action,
                asks: 'Seed the demo and start both conversations over?',
                means: lost,
                title: 'SEED THE DEMO',
                yes: 'seed it',
              }
            : null;
      }
      break;
    case 'start-agents':
      return {
        action,
        asks:
          'Start real agents for Nick and the Teammate on ' +
          `${originOf() ?? 'the real repository'}?`,
        means: 'They will open real pull requests.',
        title: 'START THE AGENTS',
        yes: 'start them',
      };
  }
};

/**
 * Returns the menu's lines, in order.
 */
export const menuItems = (setting: MenuSetting): readonly MenuItem[] => [
  ...(setting.isAlone
    ? []
    : ([
        ...startItems(setting),
        {
          action: 'seed',
          does: `put the board in its starting state${startsOver(setting)}`,
          key: 's',
          label: 'Seed the demo',
        },
        {
          action: 'reset',
          does:
            'take away everything the demo made; it lists it and asks first' + startsOver(setting),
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
