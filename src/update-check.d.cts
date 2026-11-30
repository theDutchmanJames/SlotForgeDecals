// Types for update-check.cjs, the update check shared with the other SlotForge apps (Circuit's file,
// kept exactly as Circuit has it). TypeScript reads this instead of the JavaScript, so Circuit's code
// isn't held to Decals' strict settings; keep it in step when Circuit's API changes.
declare class UpdateCheck {
  constructor(options: {
    /** Folder that holds update-check.json. */
    profile: string;
    /** The running app version. */
    current: string;
    /** package.json "homepage" (the GitHub repository). */
    homepage: string;
    fetch: (url: string, init?: object) => Promise<Response>;
    appName?: string;
    artifactPrefix?: string;
    userAgent?: string;
    /** Check when the app starts (packaged apps only). */
    automatic?: boolean;
    edition?: { platform: string; arch: string; portable?: boolean; appImage?: boolean };
    /** The folder downloads are saved to. */
    downloads?: string;
    onChange?: () => void;
    now?: () => number;
  });
  status(): any;
  startupCheck(): Promise<void>;
  check(): Promise<any>;
  setEnabled(enabled: boolean): any;
  skip(version: string): any;
  /** Throws when there is no newer version. */
  releaseUrl(): string;
  startDownload(): Promise<void>;
  cancelDownload(): any;
  /** Throws when the download isn't finished or its file is gone. */
  downloadedFile(): string;
  stop(): void;
  [field: string]: any;
}
declare const api: {
  UpdateCheck: typeof UpdateCheck;
  [helper: string]: any;
};
export = api;
