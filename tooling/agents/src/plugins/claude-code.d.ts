declare const h: (
  element: unknown,
  props: null | Readonly<Record<string, unknown>>,
  ...children: readonly unknown[]
) => unknown;

declare module 'claude-code' {
  export interface Timer {
    readonly cancel: () => void;
  }

  export interface EngineInterface {
    readonly clock: {
      readonly every: (intervalMilliseconds: number, callback: () => void) => Timer;
      readonly now: () => Promise<number>;
    };
    readonly command: {
      readonly register: (command: {
        readonly description: string;
        readonly name: string;
      }) => Promise<void>;
    };
    readonly fs: {
      readonly exists: (path: string) => Promise<boolean>;
      readonly read: (path: string) => Promise<string>;
    };
    readonly process: {
      readonly run: (command: readonly string[]) => Promise<ProcessResult>;
    };
    readonly session: {
      readonly id: () => Promise<string>;
      readonly surfaces: () => Promise<readonly string[]>;
    };
    readonly settings: {
      readonly read: (options: { readonly key: string }) => Promise<unknown>;
    };
    readonly ui: {
      readonly invalidate: (event: 'ui.render') => void;
      readonly log: (message: string, options: { readonly to: 'debug' | 'transcript' }) => void;
      readonly open: (pane: { readonly id: string; readonly title: string }) => Promise<unknown>;
      readonly resolve: (event: unknown) => { readonly Box: unknown; readonly Text: unknown };
      readonly status: (text: string | undefined) => void;
    };
  }

  export type Hook = (
    api: EngineInterface,
    event: unknown,
    next: (event: unknown) => Promise<unknown>,
  ) => Promise<unknown>;

  export type HookEvent =
    | 'command.run'
    | 'session.start'
    | 'tool.call'
    | 'turn.complete'
    | 'ui.close'
    | 'ui.render';

  export interface ProcessResult {
    readonly exitCode: number;
    readonly stdout: string;
  }

  export type Register = (on: (event: HookEvent, hook: Hook) => void) => void;
}
