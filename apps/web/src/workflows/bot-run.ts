import { failRun, runBot } from "@content-os/api/lib/run-bot";
import { getStepMetadata, RetryableError } from "workflow";

import { ENV } from "../env.server";
import { db } from "../services";

// Workflow stores what steps receive and return, so only the run's ID goes in.
// Keys, prompts and drafts stay in our database.
const work = async (runId: string) => {
  "use step";

  const { attempt, maxAttempts } = getStepMetadata();
  const shouldRetry = await runBot({
    db,
    encryptionKey: ENV.CREDENTIAL_ENCRYPTION_KEY,
    isLastAttempt: attempt >= maxAttempts,
    runId,
  });
  if (shouldRetry) {
    throw new RetryableError("The AI provider had a problem", {
      retryAfter: attempt * 10_000,
    });
  }
};
work.maxRetries = 2;

const giveUp = async (runId: string) => {
  "use step";

  await failRun(db, runId, "Something went wrong on our side. Try again.");
};

export const botRunWorkflow = async (runId: string) => {
  "use workflow";

  try {
    await work(runId);
  } catch {
    await giveUp(runId);
  }
};
