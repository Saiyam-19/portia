import { SUPPORTED_PORTS } from "../maritime/ports";
import { artifactPath, type FilesContext } from "../artifacts/shared";
import { systemPrompt, TURN } from "../prompts";
import { compileEstimate } from "../maritime/estimate";
import type { CurrentEstimate } from "./store";
import { figures } from "./tools";

/**
 * The system prompt is byte-identical for every request of every conversation, so
 * providers can reuse its cached prefix. Anything that varies — the date, saved
 * memory, form answers — travels in the user message that starts each turn.
 */
export const INSTRUCTIONS = systemPrompt(SUPPORTED_PORTS);

export type MemoryContext = {
  kind: "full" | "delta" | "none";
  version: number;
  files: Array<{ path: string; content: string }>;
  removed: string[];
  notes: string | null;
};

export type FormReply = {
  form: { title: string; fields: Array<{ name: string; label: string; unit?: string }> } | null;
  response: { title: string; values: Record<string, string>; note?: string; cancelled: boolean };
};

/** Keeps stored text from closing the envelope it is quoted in. */
function quoted(text: string) {
  return text.replace(/<\/(context|memory|file|notes|removed|estimate)>/gi, "<\\/$1>");
}

export function formReplyText({ form, response }: FormReply): string {
  if (response.cancelled) {
    return `${TURN.formDismissed(response.title)}${response.note ? `\n${response.note}` : ""}`;
  }
  const lines = [TURN.formResponse(response.title)];
  for (const field of form?.fields ?? []) {
    const value = response.values[field.name];
    lines.push(`- ${field.label}${field.unit ? ` (${field.unit})` : ""}: ${value ?? TURN.formFieldMissing}`);
  }
  if (response.note) lines.push(TURN.formNote(response.note));
  return lines.join("\n");
}

/** Today's date where the bundled ports are, so a turn near midnight carries the operational date, not UTC's. */
export function portDate(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** The user message that starts a turn: a small context envelope, then what the user said. */
export function buildTurnInput(options: { today: string; memory: MemoryContext | null; message: string | null; formReply: FormReply | null; files?: FilesContext | null; estimates?: CurrentEstimate[] }): string {
  const parts = [`<context>`, `date: ${options.today}`];
  const memory = options.memory;
  if (memory && memory.kind !== "none") {
    parts.push(`<memory kind="${memory.kind}" version="${memory.version}">`);
    if (memory.kind === "full" && !memory.files.length) parts.push(TURN.noSavedMemory);
    for (const file of memory.files) parts.push(`<file path="/memories/${file.path}">\n${quoted(file.content.trimEnd())}\n</file>`);
    for (const path of memory.removed) parts.push(`<removed path="/memories/${path}"/>`);
    parts.push(`</memory>`);
  }
  if (memory?.notes) parts.push(`<notes path="/notes/current.md">\n${quoted(memory.notes.trimEnd())}\n</notes>`);
  if (options.files) {
    for (const file of options.files.files) parts.push(`file: ${JSON.stringify({ name: file.name, path: artifactPath(file.id), revision: file.revision })}`);
    for (const id of options.files.removed) parts.push(`file removed or unavailable: ${artifactPath(id)}`);
    for (const file of options.files.attached) parts.push(`attached to this message: ${JSON.stringify({ name: file.name, path: artifactPath(file.id) })}`);
  }
  for (const { estimate, values } of options.estimates ?? []) {
    parts.push("<estimate>", quoted(JSON.stringify({ title: estimate.title, inputs_now: values, ...figures(compileEstimate(estimate)(values)) })), "</estimate>");
  }
  parts.push(`</context>`, "");
  if (options.formReply) parts.push(formReplyText(options.formReply));
  if (options.message) parts.push(options.formReply ? `\n${options.message}` : options.message);
  return parts.join("\n");
}
