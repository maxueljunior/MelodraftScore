interface ImportMetaEnv {
  /** Address of the app, the destination of the main button. */
  readonly PUBLIC_APP_URL?: string;
  /** Google Analytics ID. Without it there is no cookie banner and no Analytics (task L7). */
  readonly PUBLIC_GA_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
