import { z } from "zod";
import { MAX_TURN_ATTACHMENTS } from "../artifacts/shared";
import type { Doc } from "../../../convex/_generated/dataModel";

export type TurnDetails = NonNullable<Doc<"turns">["details"]>;
export type ChatSource = TurnDetails["sources"][number];
export type VesselDetails = TurnDetails["vessels"][number];

export const modelAliasSchema = z.enum(["model-1", "model-2"]);
export type ModelAlias = z.infer<typeof modelAliasSchema>;

/** One flat object rather than a union per type: the schema is sent with every request, so it stays small. */
export const formFieldSchema = z.object({
  name: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/i),
  label: z.string().min(1).max(160),
  type: z.enum(["text", "number", "date", "select", "radio", "textarea"]).describe("select: a dropdown of options. radio: 2-3 short options. date: YYYY-MM-DD."),
  options: z.array(z.string().min(1).max(120)).min(2).max(30).optional().describe("Choices for select or radio."),
  placeholder: z.string().max(160).optional(),
  unit: z.string().max(40).optional(),
  required: z.boolean(),
  hint: z.string().min(1).max(240).describe("Why you ask: the charge or rule it decides."),
  value: z.string().max(2_000).optional().describe("Suggested answer the user can edit."),
}).strict();

const choiceTypes = new Set(["select", "radio"]);

/** What `ask_user_input` accepts from the model. */
export const formInputSchema = z.object({
  title: z.string().min(1).max(120),
  description: z.string().max(500).optional(),
  assumptions: z.array(z.string().min(1).max(120)).max(12).optional(),
  fields: z.array(formFieldSchema).min(1).max(12),
}).strict().superRefine((form, context) => {
  const names = new Set<string>();
  const issue = (message: string) => context.addIssue({ code: "custom", message });
  for (const field of form.fields) {
    if (names.has(field.name)) issue("Field names must be unique.");
    names.add(field.name);
    if (choiceTypes.has(field.type) !== Boolean(field.options)) issue(`'${field.name}' needs options only when its type is select or radio.`);
    if (field.type === "radio" && field.options && field.options.length > 3) issue(`'${field.name}' has more than 3 options: use select.`);
    if (field.options && field.value !== undefined && !field.options.includes(field.value)) issue(`The value of '${field.name}' must be one of its options.`);
  }
});

export type FormInput = z.infer<typeof formInputSchema>;
export type FormField = z.infer<typeof formFieldSchema>;
export type FormDefinition = FormInput & { toolCallId: string };

export const chatRequestSchema = z.object({
  conversationId: z.string().min(1).max(200),
  requestId: z.string().uuid(),
  message: z.string().trim().max(4_000).optional(),
  attachmentIds: z.array(z.string().min(1).max(100)).max(MAX_TURN_ATTACHMENTS).optional(),
  formResponse: z.object({
    toolCallId: z.string().min(1).max(200),
    values: z.record(z.string(), z.string().max(2_000)),
    note: z.string().max(2_000).optional(),
    cancelled: z.boolean(),
  }).strict().optional(),
}).strict().refine(request => Boolean(request.message) || Boolean(request.formResponse) || Boolean(request.attachmentIds?.length), "Write a message or attach a file first.");

export type ChatRequest = z.infer<typeof chatRequestSchema>;

export const conversationRequestSchema = z.object({ conversationId: z.string().min(1).max(200) }).strict();

/**
 * The NDJSON events the browser receives for one turn: answer text, the model's
 * summarized reasoning and tool activity. Tool inputs and outputs stay on the server.
 */
export type PublicEvent =
  | { type: "start"; requestId: string }
  | { type: "text"; delta: string }
  | { type: "reasoning"; delta: string }
  | { type: "tool"; id: string; name: string; status: "running" | "done" | "error" }
  | { type: "form"; form: FormDefinition }
  | { type: "end"; status: "completed" | "waiting" | "cancelled" | "error"; error?: string };
