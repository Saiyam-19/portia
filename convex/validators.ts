import { v } from "convex/values";
import { PERMISSIONS } from "../src/lib/permissions";
import { SITE_PART_IDS } from "../src/lib/site/sections";

export const vPermission = v.union(...PERMISSIONS.map(permission => v.literal(permission.id)));
export const vSitePart = v.union(...SITE_PART_IDS.map(part => v.literal(part)));
export const vSiteImage = v.object({ src: v.string(), srcSet: v.optional(v.string()), avif: v.optional(v.string()), width: v.number(), height: v.number() });

export const vConversationState = v.union(
  v.literal("idle"),
  v.literal("running"),
  v.literal("waiting"),
  v.literal("error"),
  v.literal("stopped"),
);
export const vTurnStatus = v.union(
  v.literal("running"),
  v.literal("completed"),
  v.literal("waiting"),
  v.literal("cancelled"),
  v.literal("error"),
);
export const vFormField = v.object({
  name: v.string(),
  label: v.string(),
  type: v.union(v.literal("text"), v.literal("number"), v.literal("date"), v.literal("select"), v.literal("radio"), v.literal("textarea")),
  placeholder: v.optional(v.string()),
  options: v.optional(v.array(v.string())),
  unit: v.optional(v.string()),
  required: v.boolean(),
  hint: v.optional(v.string()),
  value: v.optional(v.string()),
});
export const vForm = v.object({
  toolCallId: v.string(),
  title: v.string(),
  description: v.optional(v.string()),
  assumptions: v.optional(v.array(v.string())),
  fields: v.array(vFormField),
});
export const vEstimate = v.object({
  toolCallId: v.string(),
  title: v.string(),
  basis: v.string(),
  fields: v.array(v.object({
    name: v.string(),
    label: v.string(),
    type: v.union(v.literal("number"), v.literal("date"), v.literal("select"), v.literal("radio")),
    options: v.optional(v.array(v.string())),
    unit: v.optional(v.string()),
    hint: v.string(),
    value: v.optional(v.string()),
    assumed: v.optional(v.boolean()),
  })),
  lines: v.array(v.object({
    id: v.string(),
    label: v.optional(v.string()),
    kind: v.union(v.literal("amount"), v.literal("exact")),
    formula: v.string(),
    currency: v.optional(v.string()),
    unit: v.optional(v.string()),
  })),
  convert: v.optional(v.object({ to: v.string(), rates: v.record(v.string(), v.string()) })),
  rateDates: v.optional(v.record(v.string(), v.string())),
  notes: v.optional(v.array(v.string())),
});
export const vFormValues = v.record(v.string(), v.string());
/** The current inputs of an estimate card. The card itself is a segment of its turn. */
export const vEstimateInputs = v.object({
  turnId: v.id("turns"),
  toolCallId: v.string(),
  values: vFormValues,
  /** Set once the user has changed them, so the model is told what they are now. */
  edited: v.boolean(),
});
export const vFormResponse = v.object({
  toolCallId: v.string(),
  title: v.string(),
  values: vFormValues,
  note: v.optional(v.string()),
  cancelled: v.boolean(),
});
export const vChatSource = v.object({
  kind: v.union(v.literal("tariff"), v.literal("attachment"), v.literal("vessel")),
  title: v.string(),
  url: v.optional(v.string()),
});
export const vVesselDetails = v.object({
  name: v.string(),
  fields: v.array(v.object({ label: v.string(), value: v.string() })),
});
export const vTurnDetails = v.object({ sources: v.array(vChatSource), vessels: v.array(vVesselDetails) });

/** Display projection of one assistant response; the model-facing history lives in the libfx session. */
export const vSegment = v.union(
  v.object({ type: v.literal("text"), text: v.string() }),
  v.object({ type: v.literal("reasoning"), text: v.string() }),
  v.object({ type: v.literal("tool"), id: v.string(), name: v.string(), status: v.union(v.literal("done"), v.literal("error"), v.literal("running")) }),
  v.object({ type: v.literal("form"), form: vForm }),
  v.object({ type: v.literal("estimate"), estimate: vEstimate }),
);
export const vUsage = v.object({
  modelCalls: v.number(),
  inputTokens: v.number(),
  outputTokens: v.number(),
  cacheReadTokens: v.number(),
  cacheWriteTokens: v.number(),
});
export const vMemoryFile = v.object({ path: v.string(), content: v.string() });
export const vArtifactRef = v.object({ id: v.string(), name: v.string(), mimeType: v.string(), size: v.number(), revision: v.number() });
export const vFilesContext = v.object({ files: v.array(vArtifactRef), removed: v.array(v.string()), attached: v.array(vArtifactRef) });
/** What a turn's prompt carries about saved memory, chosen atomically with the claim. */
export const vMemoryContext = v.object({
  kind: v.union(v.literal("full"), v.literal("delta"), v.literal("none")),
  version: v.number(),
  files: v.array(vMemoryFile),
  removed: v.array(v.string()),
  notes: v.union(v.string(), v.null()),
});
