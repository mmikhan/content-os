import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogle } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { createXai } from "@ai-sdk/xai";
import type { LanguageModel } from "ai";
import { z } from "zod";

import { PROVIDER_INFO } from "./catalog";
import type { Provider } from "./catalog";

export interface ModelOption {
  id: string;
  name: string;
}

export const createModel = (
  provider: Provider,
  apiKey: string,
  model: string
): LanguageModel => {
  switch (provider) {
    case "anthropic": {
      return createAnthropic({ apiKey })(model);
    }
    case "google": {
      return createGoogle({ apiKey })(model);
    }
    case "openai": {
      return createOpenAI({ apiKey })(model);
    }
    case "xai": {
      return createXai({ apiKey })(model);
    }
    default: {
      throw new Error("Unknown AI provider");
    }
  }
};

/** Google and xAI answer a bad key with a 400, so the body decides there. */
export const isKeyRejected = (status: number, body: string) =>
  status === 401 ||
  status === 403 ||
  (status === 400 && /api[_ ]key/iu.test(body));

export class KeyRejectedError extends Error {
  constructor(provider: Provider) {
    super(`${PROVIDER_INFO[provider].name} didn't accept this key.`);
    this.name = "KeyRejectedError";
  }
}

const openAiList = z.object({
  data: z.array(z.object({ created: z.number().optional(), id: z.string() })),
});
const anthropicList = z.object({
  data: z.array(z.object({ display_name: z.string(), id: z.string() })),
});
const googleList = z.object({
  models: z.array(
    z.object({
      displayName: z.string().optional(),
      name: z.string(),
      supportedGenerationMethods: z.array(z.string()).optional(),
    })
  ),
});

// OpenAI and xAI list every kind of model together, without saying which write.
const NOT_TEXT =
  /audio|dall-e|embedding|image|imagine|instruct|moderation|realtime|search|sora|transcribe|tts|video|whisper/u;

const parseOpenAiStyle = (body: unknown): ModelOption[] =>
  openAiList
    .parse(body)
    .data.filter(
      ({ id }) => /^(?:gpt-|grok-|o\d)/u.test(id) && !NOT_TEXT.test(id)
    )
    .toSorted((a, b) => (b.created ?? 0) - (a.created ?? 0))
    .map(({ id }) => ({ id, name: id }));

const SOURCES: Record<
  Provider,
  {
    headers: (apiKey: string) => Record<string, string>;
    parse: (body: unknown) => ModelOption[];
    url: string;
  }
> = {
  anthropic: {
    headers: (apiKey) => ({
      "anthropic-version": "2023-06-01",
      "x-api-key": apiKey,
    }),
    parse: (body) =>
      anthropicList
        .parse(body)
        .data.map(({ display_name, id }) => ({ id, name: display_name })),
    url: "https://api.anthropic.com/v1/models?limit=100",
  },
  google: {
    headers: (apiKey) => ({ "x-goog-api-key": apiKey }),
    parse: (body) =>
      googleList
        .parse(body)
        .models.filter(
          ({ name, supportedGenerationMethods }) =>
            name.startsWith("models/gemini-") &&
            supportedGenerationMethods?.includes("generateContent") &&
            !NOT_TEXT.test(name)
        )
        .map(({ displayName, name }) => {
          const id = name.replace("models/", "");
          return { id, name: displayName ?? id };
        }),
    url: "https://generativelanguage.googleapis.com/v1beta/models?pageSize=200",
  },
  openai: {
    headers: (apiKey) => ({ Authorization: `Bearer ${apiKey}` }),
    parse: parseOpenAiStyle,
    url: "https://api.openai.com/v1/models",
  },
  xai: {
    headers: (apiKey) => ({ Authorization: `Bearer ${apiKey}` }),
    parse: parseOpenAiStyle,
    url: "https://api.x.ai/v1/models",
  },
};

/**
 * The models this key can use, straight from the provider, so the list is never
 * out of date. It costs nothing, which also makes it a good test of a new key.
 */
export const listModels = async (provider: Provider, apiKey: string) => {
  const { headers, parse, url } = SOURCES[provider];
  const response = await fetch(url, {
    headers: headers(apiKey),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    if (isKeyRejected(response.status, await response.text())) {
      throw new KeyRejectedError(provider);
    }
    throw new Error(
      `${PROVIDER_INFO[provider].name} isn't responding. Try again in a minute.`
    );
  }
  return parse(await response.json());
};
