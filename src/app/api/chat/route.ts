import { after } from "next/server";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { berthwiseAgent } from "@/lib/agent/server";
import { generateChatTitle } from "@/lib/agent/title";
import { authHelpers } from "@/lib/auth/server";
import { chatRequestSchema, type PublicEvent } from "@/lib/chat/contracts";
import { errorResponse, guard, json, ndjson } from "@/lib/chat/http";

export const runtime = "nodejs";
export const maxDuration = 300;

const encoder = new TextEncoder();
function events(...items: PublicEvent[]) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const item of items) controller.enqueue(encoder.encode(`${JSON.stringify(item)}\n`));
      controller.close();
    },
  });
}

/** Starts a turn and streams its public events as NDJSON. A retried request rejoins its turn. */
export async function POST(request: Request) {
  const rejected = guard(request, { mutation: true });
  if (rejected) return rejected;
  const parsed = chatRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: "Invalid request." }, 400);
  const body = parsed.data;
  try {
    const claim = await authHelpers().fetchAuthMutation(api.conversations.claimTurn, {
      conversationId: body.conversationId as Id<"conversations">,
      requestId: body.requestId,
      ...(body.message ? { message: body.message } : {}),
      ...(body.attachmentIds?.length ? { attachmentIds: body.attachmentIds as Id<'artifacts'>[] } : {}),
      ...(body.formResponse ? { formResponse: body.formResponse } : {}),
    });
    const agent = await berthwiseAgent();
    if (claim.replayed) {
      if (claim.status === "running" && claim.fxSessionId) {
        return ndjson(agent.reconnect({ fxSessionId: claim.fxSessionId, requestId: claim.requestId, turnId: claim.turnId }));
      }
      const status = claim.status === "running" ? "error" : claim.status;
      return ndjson(events({ type: "start", requestId: claim.requestId }, { type: "end", status }));
    }
    const { titlePlaceholder } = claim;
    if (titlePlaceholder && claim.message) {
      const message = claim.message;
      // Titles a new chat while its first turn streams (the response lasts the whole turn,
      // so the work starts now and `after` only keeps it alive). A failure keeps the stand-in.
      after((async () => {
        try {
          const title = await generateChatTitle(message);
          if (title) await authHelpers().fetchAuthMutation(api.conversations.applyGeneratedTitle, { conversationId: claim.conversationId, placeholder: titlePlaceholder, title });
        } catch (error) {
          console.warn("chat_title_failed", error instanceof Error ? error.message : error);
        }
      })());
    }
    return ndjson(await agent.start({
      turnId: claim.turnId,
      requestId: claim.requestId,
      conversationId: claim.conversationId,
      ownerId: claim.ownerId,
      fxSessionId: claim.fxSessionId,
      modelAlias: claim.modelAlias,
      message: claim.message,
      form: claim.form,
      formResponse: claim.formResponse,
      memoryContext: claim.memoryContext,
      filesContext: claim.filesContext,
    }));
  } catch (error) {
    return errorResponse(error);
  }
}
