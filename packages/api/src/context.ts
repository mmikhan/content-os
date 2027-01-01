import type { Session } from "@content-os/auth";
import type { Database } from "@content-os/db";

import type { XApp } from "./lib/x-tokens";

export interface Context {
  session: Session | null;
  db: Database;
  /** Base64 of 32 random bytes. Protects customers' AI keys at rest. */
  encryptionKey: string;
  /** Hands a queued bot run to the background worker. */
  startRun: (runId: string) => Promise<void>;
  /** Books the background job that sends an approved post at its time. */
  startPublication: (publicationId: string, at: Date) => Promise<void>;
  /** Null until this server has X developer keys. */
  xApp: XApp | null;
}
