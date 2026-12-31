/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as access from "../access.js";
import type * as admin from "../admin.js";
import type * as agent from "../agent.js";
import type * as artifacts from "../artifacts.js";
import type * as auth from "../auth.js";
import type * as conversations from "../conversations.js";
import type * as email from "../email.js";
import type * as http from "../http.js";
import type * as lib_accessCodes from "../lib/accessCodes.js";
import type * as lib_accounts from "../lib/accounts.js";
import type * as lib_admin from "../lib/admin.js";
import type * as lib_artifacts from "../lib/artifacts.js";
import type * as lib_chat from "../lib/chat.js";
import type * as lib_estimates from "../lib/estimates.js";
import type * as lib_gate from "../lib/gate.js";
import type * as lib_memory from "../lib/memory.js";
import type * as lib_publicChat from "../lib/publicChat.js";
import type * as signup from "../signup.js";
import type * as site from "../site.js";
import type * as validators from "../validators.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  access: typeof access;
  admin: typeof admin;
  agent: typeof agent;
  artifacts: typeof artifacts;
  auth: typeof auth;
  conversations: typeof conversations;
  email: typeof email;
  http: typeof http;
  "lib/accessCodes": typeof lib_accessCodes;
  "lib/accounts": typeof lib_accounts;
  "lib/admin": typeof lib_admin;
  "lib/artifacts": typeof lib_artifacts;
  "lib/chat": typeof lib_chat;
  "lib/estimates": typeof lib_estimates;
  "lib/gate": typeof lib_gate;
  "lib/memory": typeof lib_memory;
  "lib/publicChat": typeof lib_publicChat;
  signup: typeof signup;
  site: typeof site;
  validators: typeof validators;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  betterAuth: import("@convex-dev/better-auth/_generated/component.js").ComponentApi<"betterAuth">;
  resend: import("@convex-dev/resend/_generated/component.js").ComponentApi<"resend">;
};
