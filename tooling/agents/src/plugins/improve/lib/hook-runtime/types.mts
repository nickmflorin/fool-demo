export type HookInput = {
  readonly cwd: unknown;
  readonly prompt: unknown;
  readonly session_id: unknown;
  readonly stop_hook_active: unknown;
  readonly tool_input: unknown;
  readonly tool_name: unknown;
};

export type HookContext = {
  readonly cwd: string;
  readonly environment: NodeJS.ProcessEnv;
  readonly now: Date;
};

export type HookRun = {
  readonly cwd: string;
  readonly environment: NodeJS.ProcessEnv;
};

export type HookOutput = {
  readonly stderr?: string[];
  readonly stdout?: string;
};

export type HookHandler = (
  input: HookInput,
  context: HookContext,
) => HookOutput | Promise<HookOutput>;
