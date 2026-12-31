import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { vArtifactRef, vConversationState, vEstimateInputs, vForm, vFormResponse, vPermission, vSegment, vSiteImage, vSitePart, vTurnDetails, vTurnStatus, vUsage } from "./validators";

export default defineSchema({
  conversations: defineTable({
    ownerId: v.string(),
    title: v.string(),
    pinned: v.optional(v.boolean()),
    /** Unused since every chat moved to one model; only older rows have it. */
    modelAlias: v.optional(v.string()),
    /** libfx session holding the model-facing history; set once its first prompt is accepted. */
    fxSessionId: v.optional(v.string()),
    state: vConversationState,
    activeTurnId: v.optional(v.id("turns")),
    pendingForm: v.optional(vForm),
    /** Inputs of the conversation's latest estimate cards, oldest first. */
    estimates: v.optional(v.array(vEstimateInputs)),
    nextOrder: v.number(),
    /** Memory files (path → content hash) this conversation's model context already contains. */
    memorySeen: v.array(v.object({ path: v.string(), hash: v.string() })),
    /** Set after compaction or a failed prompt: the next turn carries a full memory snapshot. */
    memoryRefresh: v.boolean(),
    artifactIds: v.optional(v.array(v.id("artifacts"))),
    artifactSeen: v.optional(v.array(vArtifactRef)),
    updatedAt: v.number(),
  })
    .index("by_owner_and_updated_at", ["ownerId", "updatedAt"])
    .index("by_fx_session", ["fxSessionId"]),

  turns: defineTable({
    conversationId: v.id("conversations"),
    ownerId: v.string(),
    requestId: v.string(),
    order: v.number(),
    prompt: v.string(),
    formResponse: v.optional(vFormResponse),
    attachments: v.optional(v.array(vArtifactRef)),
    segments: v.array(vSegment),
    details: v.optional(vTurnDetails),
    status: vTurnStatus,
    error: v.optional(v.string()),
    usage: v.optional(vUsage),
    startedAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_conversation_and_order", ["conversationId", "order"])
    .index("by_owner_and_request", ["ownerId", "requestId"]),

  /** Long-term, cross-conversation memory: small markdown files the agent sees under /memories. */
  memories: defineTable({
    ownerId: v.string(),
    path: v.string(),
    content: v.string(),
    hash: v.string(),
    conversationId: v.optional(v.id("conversations")),
    updatedAt: v.number(),
  }).index("by_owner_and_path", ["ownerId", "path"]),
  memoryHeads: defineTable({ ownerId: v.string(), version: v.number() }).index("by_owner", ["ownerId"]),

  /** Per-conversation working notes (/notes/current.md); they anchor long tasks across compaction. */
  notes: defineTable({
    conversationId: v.id("conversations"),
    ownerId: v.string(),
    content: v.string(),
    updatedAt: v.number(),
  }).index("by_conversation", ["conversationId"]),

  /** Accounts that sign in at the admin address, and only there. */
  admins: defineTable({
    /** Unset while invited: the account comes once they open the link and choose a password. */
    userId: v.optional(v.string()),
    email: v.string(),
    /** Null once access is removed: the account can't sign in, but its chats are kept. */
    role: v.union(v.literal("master"), v.id("adminRoles"), v.null()),
  })
    .index("by_user", ["userId"])
    .index("by_email", ["email"])
    .index("by_role", ["role"]),
  adminRoles: defineTable({ name: v.string(), permissions: v.array(vPermission) }),
  /** The codes that open the admin sign-in, each with the pass a browser holds once it has entered it. */
  accessCodes: defineTable({
    label: v.string(), codeHash: v.string(), pass: v.string(), createdAt: v.number(), lastUsedAt: v.optional(v.number()),
  })
    .index("by_hash", ["codeHash"])
    .index("by_pass", ["pass"]),

  requestBudgets: defineTable({ ownerId: v.string(), kind: v.string(), timestamps: v.array(v.number()) })
    .index("by_owner_and_kind", ["ownerId", "kind"]),

  artifacts: defineTable({
    ownerId: v.string(), name: v.string(), sourceName: v.optional(v.string()), mimeType: v.string(), size: v.number(),
    fileKey: v.string(), markdownKey: v.optional(v.string()),
    retiredKeys: v.optional(v.array(v.string())),
    /** The last ready version while a replacement converts; restored if the replacement fails. */
    fallback: v.optional(v.object({ fileKey: v.string(), markdownKey: v.string(), name: v.string(), sourceName: v.optional(v.string()), mimeType: v.string(), size: v.number() })),
    revision: v.number(),
    status: v.union(v.literal('uploading'), v.literal("processing"), v.literal("ready"), v.literal("error"), v.literal("deleting")),
    error: v.optional(v.string()), createdAt: v.number(), updatedAt: v.number(),
  })
    .index("by_owner_and_updated_at", ["ownerId", "updatedAt"])
    .index("by_file_key", ["fileKey"])
    .searchIndex("by_name", { searchField: "name", filterFields: ["ownerId"] }),

  /** Landing page sections an admin has changed, as JSON checked by src/lib/site/content.ts. The rest use its defaults. */
  siteContent: defineTable({
    section: vSitePart,
    /** Set while it differs from what is live. */
    draft: v.optional(v.string()),
    published: v.optional(v.string()),
  }).index("by_section", ["section"]),
  /** Images uploaded for the landing page, optimised. `files` holds every width in `image`. */
  siteMedia: defineTable({ name: v.string(), image: vSiteImage, files: v.array(v.id("_storage")), size: v.number(), originalSize: v.number() })
    .index("by_src", ["image.src"]),
});
