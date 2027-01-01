import { createAuth } from "@content-os/auth";
import { createDb } from "@content-os/db";

import { ENV } from "./env.server";

export const db = createDb(ENV);
export const auth = createAuth(ENV, db);
