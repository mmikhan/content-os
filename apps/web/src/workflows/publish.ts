import { giveUpPublishing, publishPost } from "@content-os/api/lib/publish";
import { getStepMetadata, sleep } from "workflow";

import { ENV } from "../env.server";
import { db } from "../services";
import { getXApp } from "../x-app";

const MAX_TRIES = 5;

const publish = async (publicationId: string) => {
  "use step";

  return await publishPost({
    app: getXApp(),
    db,
    encryptionKey: ENV.CREDENTIAL_ENCRYPTION_KEY,
    isRedelivery: getStepMetadata().attempt > 1,
    publicationId,
  });
};

const giveUp = async (publicationId: string) => {
  "use step";

  await giveUpPublishing(db, publicationId);
};

const publishWithin = async (publicationId: string, tries: number) => {
  const wait = await publish(publicationId);
  if (wait === null) {
    return;
  }
  if (tries <= 1) {
    await giveUp(publicationId);
    return;
  }
  await sleep(wait);
  await publishWithin(publicationId, tries - 1);
};

/**
 * Waits for a post's time, then sends it. If the person takes the post off the
 * calendar first, there's nothing left to claim and this ends quietly.
 */
export const publishWorkflow = async (publicationId: string, at: Date) => {
  "use workflow";

  await sleep(at);
  await publishWithin(publicationId, MAX_TRIES);
};
