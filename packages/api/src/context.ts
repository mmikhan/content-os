import type { Session } from "@content-os/auth";
import type { Database } from "@content-os/db";

export interface Context {
  session: Session | null;
  db: Database;
  /** Base64 of 32 random bytes. Protects customers' AI keys at rest. */
  encryptionKey: string;
  /** Hands a queued bot run to the background worker. */
  startRun: (runId: string) => Promise<void>;
}
