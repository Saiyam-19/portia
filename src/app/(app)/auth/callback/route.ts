import { redirect } from "next/navigation";

/** Where the link in a confirmation email ends up, signed in unless the link was no good. */
export function GET(request: Request) {
  redirect(new URL(request.url).searchParams.has("error") ? "/login?notice=bad-link" : "/dashboard");
}
