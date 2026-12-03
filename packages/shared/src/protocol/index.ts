import type { z } from "zod";

export * from "./game-room-messages.ts";
export * from "./lobby-messages.ts";
export * from "./shared-schemas.ts";

export type ParsedMessageResult<MessageType> =
  | { readonly wasParsedSuccessfully: true; readonly message: MessageType }
  | { readonly wasParsedSuccessfully: false; readonly problemDescription: string };

/**
 * Turns raw WebSocket text into a validated, fully typed message. Both the server and
 * the client use this on everything they receive, so a malformed or outdated message is
 * reported instead of crashing deep inside the game.
 */
export function parseIncomingMessage<MessageSchema extends z.ZodType>(
  messageSchema: MessageSchema,
  rawMessageText: unknown,
): ParsedMessageResult<z.infer<MessageSchema>> {
  if (typeof rawMessageText !== "string") {
    return { wasParsedSuccessfully: false, problemDescription: "Expected a text message" };
  }
  let decodedJson: unknown;
  try {
    decodedJson = JSON.parse(rawMessageText);
  } catch {
    return { wasParsedSuccessfully: false, problemDescription: "Message was not valid JSON" };
  }
  const validationResult = messageSchema.safeParse(decodedJson);
  if (!validationResult.success) {
    return { wasParsedSuccessfully: false, problemDescription: validationResult.error.message };
  }
  return { wasParsedSuccessfully: true, message: validationResult.data };
}

/**
 * Typed encoder: only a value matching the message type can be sent, so a typo in a
 * message name or a missing field is a compile error on the sending side.
 */
export function encodeOutgoingMessage<MessageType>(message: MessageType): string {
  return JSON.stringify(message);
}
