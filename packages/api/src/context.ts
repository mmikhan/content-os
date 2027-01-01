import type { Session } from "@content-os/auth";
import type { Database } from "@content-os/db";

export interface Context {
  session: Session | null;
  db: Database;
}
