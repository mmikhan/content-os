/** Safe for the browser: no provider SDKs in here. */
export const PROVIDERS = ["anthropic", "openai", "google", "xai"] as const;

export type Provider = (typeof PROVIDERS)[number];

export const PROVIDER_INFO: Record<Provider, { keyUrl: string; name: string }> =
  {
    anthropic: {
      keyUrl: "https://platform.claude.com/settings/keys",
      name: "Anthropic",
    },
    google: {
      keyUrl: "https://aistudio.google.com/apikey",
      name: "Google",
    },
    openai: {
      keyUrl: "https://platform.openai.com/api-keys",
      name: "OpenAI",
    },
    xai: { keyUrl: "https://console.x.ai", name: "xAI" },
  };

/** The bots that can work today. The rest need a connected X account. */
export const WRITING_BOTS = [
  "idea_engine",
  "hook_lab",
  "draft_writer",
] as const;

export type WritingBot = (typeof WRITING_BOTS)[number];

export const WRITABLE_FORMATS = ["post", "thread"] as const;

export type WritableFormat = (typeof WRITABLE_FORMATS)[number];
