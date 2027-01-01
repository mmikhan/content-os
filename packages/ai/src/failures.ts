import {
  APICallError,
  NoObjectGeneratedError,
  NoOutputGeneratedError,
} from "ai";

import { PROVIDER_INFO } from "./catalog";
import type { Provider } from "./catalog";
import { isKeyRejected } from "./providers";

export interface Failure {
  keyRejected: boolean;
  /** Shown to the person, so it says what they can do. */
  message: string;
  retry: boolean;
}

const fail = (message: string, retry = false): Failure => ({
  keyRejected: false,
  message,
  retry,
});

export const describeFailure = (
  error: unknown,
  provider: Provider
): Failure => {
  const { name } = PROVIDER_INFO[provider];

  if (APICallError.isInstance(error)) {
    const status = error.statusCode ?? 0;
    const body = `${error.message} ${error.responseBody ?? ""}`;

    if (/billing|credit|insufficient_quota/iu.test(body) || status === 402) {
      return fail(`Your ${name} account is out of credit. Top it up to go on.`);
    }
    if (isKeyRejected(status, body)) {
      return {
        ...fail(`${name} didn't accept your key. Add a new one in Settings.`),
        keyRejected: true,
      };
    }
    if (status === 404) {
      return fail(
        `${name} doesn't offer this model. Pick another in Settings.`
      );
    }
    if (status === 429) {
      return fail(`${name} is limiting your requests. Try again later.`, true);
    }
    return error.isRetryable
      ? fail(`${name} isn't responding. Try again in a minute.`, true)
      : fail(`${name} couldn't handle this. Try another model in Settings.`);
  }

  if (
    NoObjectGeneratedError.isInstance(error) ||
    NoOutputGeneratedError.isInstance(error)
  ) {
    return fail("The model's answer wasn't usable. Try another model.", true);
  }

  return fail("Something went wrong on our side. Try again.", true);
};
