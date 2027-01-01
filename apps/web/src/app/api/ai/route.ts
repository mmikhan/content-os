import { DevToolsTelemetry } from "@ai-sdk/devtools";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  streamText,
  toUIMessageStream,
} from "ai";
import type { UIMessage } from "ai";

import { ENV } from "../../../env.server";

export const maxDuration = 30;

export async function POST(req: Request) {
  const { messages }: { messages: UIMessage[] } = await req.json();
  const google = createGoogleGenerativeAI({
    apiKey: ENV.GOOGLE_GENERATIVE_AI_API_KEY,
  });
  const model = google("gemini-3.5-flash-lite");
  const integrations =
    process.env.NODE_ENV === "development" ? [DevToolsTelemetry()] : [];
  const result = streamText({
    model,
    messages: await convertToModelMessages(messages),
    abortSignal: req.signal,
    telemetry: { integrations },
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
}
