import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { z } from 'zod';

/**
 * A demo run's configuration, as the control contract's "Run profiles" section fixes it.
 */
export const RunProfileSchema = z
  .object({
    agents: z.enum(['scripted', 'live']),
    ci: z.enum(['simulated', 'actions']),
    description: z.string(),
    /**
     * The simulation engine's run, where the profile plays one: which scenario and seed, whether
     * its GitHub actions are mirrored on the repository, and where the run pauses to show GitHub.
     */
    engine: z
      .object({
        mirror: z.boolean().optional(),
        pausePoints: z.array(z.enum(['mergePrompt', 'plantedCiFailure', 'selfReviewPosted'])),
        scenario: z.enum(['conversation', 'single', 'team']),
        seed: z.number().int(),
      })
      .strict()
      .optional(),
    github: z.enum(['simulated', 'real']),
    /**
     * How much each live session spends, where the profile's agents are real: the model and effort
     * of the session and of every agent under it, and the most minutes it runs.
     */
    live: z
      .object({
        effort: z.enum(['high', 'low', 'medium']),
        minutes: z.number().positive(),
        model: z.enum(['haiku', 'opus', 'sonnet']),
      })
      .strict()
      .optional(),
    name: z.string().regex(/^[a-z0-9-]+$/),
    pace: z.union([z.number().positive(), z.literal('instant')]),
    recording: z.string().optional(),
    teammate: z.boolean(),
    trouble: z
      .object({
        /**
         * How many pull requests the simulated CI plants a failing check on, none where absent.
         */
        ciFailures: z.number().int().min(0).optional(),
        enabled: z.boolean(),
        rate: z.number().min(0).max(1),
        schedule: z.string().optional(),
      })
      .strict(),
  })
  .strict();

export type RunProfile = z.infer<typeof RunProfileSchema>;

export type GitHubMode = RunProfile['github'];

/**
 * The profile a command uses when none is named and the `active` pointer is missing, empty or names
 * a profile that cannot be read: everything simulated, so a presenter who never picked a profile
 * touches nothing on github.com.
 */
export const DefaultProfileName = 'dev';

export const ProfilesDirectory = fileURLToPath(new URL('./', import.meta.url));

export const ActiveFileName = 'active';

export class ProfileError extends Error {
  public override readonly name = 'ProfileError';
}

/**
 * The run profiles in one folder, with the `active` pointer that names the one every demo command
 * uses when given no `--profile`.
 */
export class RunProfiles {
  public get activeName(): string {
    return this.active().name;
  }
  readonly #activeDirectory: string;
  readonly #directory: string;

  private constructor(directory: string, activeDirectory: string) {
    this.#directory = directory;
    this.#activeDirectory = activeDirectory;
  }

  /**
   * Opens the profiles in `directory`, with the `active` pointer kept in `activeDirectory`: the
   * main checkout's `demo/profiles/`, so every worktree shares one choice.
   */
  public static at(
    directory: string = ProfilesDirectory,
    activeDirectory: string = directory,
  ): RunProfiles {
    return new RunProfiles(directory, activeDirectory);
  }

  public active(): RunProfile {
    const path = join(this.#activeDirectory, ActiveFileName);
    const name = existsSync(path) ? readFileSync(path, 'utf8').trim() : '';
    if (name !== '') {
      try {
        return this.read(name);
      } catch (error) {
        if (!(error instanceof ProfileError) && !(error instanceof SyntaxError)) {
          throw error;
        }
      }
    }
    return this.read(DefaultProfileName);
  }

  public list(): readonly RunProfile[] {
    return readdirSync(this.#directory)
      .filter(file => file.endsWith('.json'))
      .sort()
      .map(file => this.read(file.slice(0, -'.json'.length)));
  }

  public read(name: string): RunProfile {
    const path = join(this.#directory, `${name}.json`);
    if (!/^[a-z0-9-]+$/.test(name) || !existsSync(path)) {
      throw new ProfileError(`No run profile named "${name}" in ${this.#directory}.`);
    }
    const parsed = RunProfileSchema.safeParse(JSON.parse(readFileSync(path, 'utf8')));
    if (!parsed.success) {
      throw new ProfileError(
        `The run profile ${path} is invalid: ${parsed.error.issues
          .map(issue => `${issue.path.join('.')}: ${issue.message}`)
          .join('; ')}`,
      );
    }
    if (parsed.data.name !== name) {
      throw new ProfileError(
        `The run profile ${path} is named "${parsed.data.name}", not "${name}".`,
      );
    }
    return parsed.data;
  }

  public use(name: string): RunProfile {
    const profile = this.read(name);
    mkdirSync(this.#activeDirectory, { recursive: true });
    writeFileSync(join(this.#activeDirectory, ActiveFileName), `${name}\n`);
    return profile;
  }
}

/**
 * Describes what a demo command resolved from its own flags and the active profile: the profile,
 * the GitHub it talks to, and its arguments with `--profile` and `--github` taken out.
 */
export interface ResolvedRun {
  readonly argv: readonly string[];
  /**
   * Whether `--profile` named the profile, rather than the `active` pointer choosing it.
   */
  readonly explicit: boolean;
  readonly github: GitHubMode;
  readonly profile: RunProfile;
}

const GitHubAliases: Readonly<Partial<Record<string, GitHubMode>>> = {
  fake: 'simulated',
  real: 'real',
  simulated: 'simulated',
};

/**
 * Resolves `--profile <name>` and `--github fake|simulated|real` from a command's arguments: an
 * explicit `--github` wins, then the named profile, then the active one.
 */
export const resolveRun = (argv: readonly string[], profiles: RunProfiles): ResolvedRun => {
  const rest: string[] = [];
  let profileName: string | undefined;
  let github: string | undefined;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index] ?? '';
    const [flag, inline] = arg.includes('=')
      ? [arg.slice(0, arg.indexOf('=')), arg.slice(arg.indexOf('=') + 1)]
      : [arg, undefined];
    if (flag === '--profile' || flag === '--github') {
      const value = inline ?? argv.at(index + 1);
      if (inline === undefined) {
        index += 1;
      }
      if (value === undefined || value.startsWith('--')) {
        throw new ProfileError(`${flag} takes a value.`);
      }
      if (flag === '--profile') {
        profileName = value;
      } else {
        github = value;
      }
      continue;
    }
    rest.push(arg);
  }
  const profile = profileName === undefined ? profiles.active() : profiles.read(profileName);
  if (github !== undefined && GitHubAliases[github] === undefined) {
    throw new ProfileError(`--github takes fake, simulated or real, not "${github}".`);
  }
  return {
    argv: rest,
    explicit: profileName !== undefined,
    github: github === undefined ? profile.github : (GitHubAliases[github] ?? 'real'),
    profile,
  };
};
