import { createHmac, randomBytes } from "node:crypto";
import { databaseRevision } from "../db/revision.ts";

const session = randomBytes(32);
export function reviewToken(action: string, scope: string | number): string {
  return createHmac("sha256", session)
    .update(JSON.stringify([action, scope, databaseRevision()]))
    .digest("hex");
}
