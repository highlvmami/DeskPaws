declare global {
  interface Window {
    /** Exposed by the preload. Each renderer re-types it with its own surface (see bridge.ts). */
    deskpaws: unknown;
  }
}

export {};
