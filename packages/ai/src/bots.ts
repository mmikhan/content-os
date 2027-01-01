import { generateText, Output } from "ai";
import type { LanguageModel } from "ai";
import { z } from "zod";

import type { WritableFormat } from "./catalog";
import { X_POST_LIMIT, xLength } from "./text";

export interface Profile {
  niche: string;
  voice: string;
}

interface Source {
  detail: string | null;
  kind: string;
  title: string;
}

interface Usage {
  inputTokens: number;
  outputTokens: number;
}

interface Job {
  model: LanguageModel;
  profile: Profile;
}

const TIMEOUT = 120_000;
const IDEAS = 5;
const HOOKS = 5;

const instructions = ({ niche, voice }: Profile, task: string) =>
  `You help one person write for X (Twitter).

What they post about: ${niche}
How they sound: ${voice}

${task}

Never make up facts about them: no invented numbers, customers, events or quotes. When a line needs something only they know, leave a short placeholder in square brackets, such as [number of users]. Use as few placeholders as you can.

Write like a person talking. Be specific and plain. No hashtags, no emoji unless their voice uses them, no "Here's the thing", no "Let that sink in", no "It's not X, it's Y".`;

const ideaSchema = z.object({
  detail: z
    .string()
    .describe("The angle in one sentence: what the post would argue or show"),
  title: z.string().describe("The idea in under 12 words"),
});

const hookSchema = z.object({
  detail: z.string().describe("Why it would stop a reader, in under 12 words"),
  title: z.string().describe("The opening line, ready to post"),
});

const draftSchema = z.object({
  segments: z
    .array(z.string())
    .describe("The posts in order. A single post has exactly one."),
  title: z
    .string()
    .describe("A plain label for a list, under 8 words. It isn't posted."),
});

const describeSource = ({ detail, kind, title }: Source) =>
  `${kind === "hook" ? "Opening line" : "Idea"}: ${title}${detail ? `\nAngle: ${detail}` : ""}`;

const usageOf = (usage: {
  inputTokens: number | undefined;
  outputTokens: number | undefined;
}): Usage => ({
  inputTokens: usage.inputTokens ?? 0,
  outputTokens: usage.outputTokens ?? 0,
});

// Retries belong to the background job, so a failure isn't retried twice over.
const shared = { maxRetries: 0, timeout: TIMEOUT };

export const findIdeas = async ({
  avoid,
  model,
  profile,
}: Job & { avoid: readonly string[] }) => {
  const { output, usage } = await generateText({
    ...shared,
    instructions: instructions(
      profile,
      `Suggest ${IDEAS} ideas for posts. Each needs its own angle and has to be something this person could write from experience. Mix opinions, lessons, how-tos and questions.`
    ),
    model,
    output: Output.array({
      element: ideaSchema,
      maxItems: IDEAS,
      minItems: 1,
    }),
    prompt:
      avoid.length > 0
        ? `They already have these, so don't repeat them:\n${avoid.map((title) => `- ${title}`).join("\n")}`
        : "They don't have any ideas saved yet.",
  });
  return { results: output, usage: usageOf(usage) };
};

export const findHooks = async ({
  model,
  profile,
  source,
}: Job & { source: Source }) => {
  const { output, usage } = await generateText({
    ...shared,
    instructions: instructions(
      profile,
      `Write ${HOOKS} different opening lines for one post. Each has to make sense alone, stay under 120 characters and promise only what the post can deliver.`
    ),
    model,
    output: Output.array({
      element: hookSchema,
      maxItems: HOOKS,
      minItems: 1,
    }),
    prompt: describeSource(source),
  });
  return { results: output, usage: usageOf(usage) };
};

const FORMAT_TASKS: Record<WritableFormat, string> = {
  post: `Write one post of at most ${X_POST_LIMIT} characters.`,
  thread: `Write a thread of 3 to 8 posts, each at most ${X_POST_LIMIT} characters. The first has to work alone. Each one after it adds something new. Don't number them or write "thread".`,
};

const usable = (segments: readonly string[], format: WritableFormat) =>
  segments
    .map((segment) => segment.trim())
    .filter(Boolean)
    .slice(0, format === "post" ? 1 : 25);

export const writeDraft = async ({
  format,
  model,
  profile,
  source,
}: Job & { format: WritableFormat; source: Source }) => {
  const write = async (prompt: string) => {
    const { output, usage } = await generateText({
      ...shared,
      instructions: instructions(profile, FORMAT_TASKS[format]),
      model,
      output: Output.object({ schema: draftSchema }),
      prompt,
    });
    return {
      segments: usable(output.segments, format),
      title: output.title.trim(),
      usage: usageOf(usage),
    };
  };

  const request =
    source.kind === "hook"
      ? `${describeSource(source)}\n\nStart with that opening line, word for word.`
      : describeSource(source);
  const first = await write(request);
  const isLong = first.segments.some(
    (segment) => xLength(segment) > X_POST_LIMIT
  );
  if (!isLong) {
    return first;
  }

  // Models count characters badly. One more try usually fixes it, and the
  // editor flags whatever is still too long.
  const second = await write(
    `${request}\n\nThis version was too long:\n${first.segments.join("\n---\n")}\n\nKeep the meaning and cut every post to ${X_POST_LIMIT - 40} characters or fewer.`
  );
  return {
    ...second,
    usage: {
      inputTokens: first.usage.inputTokens + second.usage.inputTokens,
      outputTokens: first.usage.outputTokens + second.usage.outputTokens,
    },
  };
};
