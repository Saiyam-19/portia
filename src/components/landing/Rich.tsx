import { Fragment } from "react";

/** Landing copy as an admin types it: line breaks are kept and *asterisks* are italics. */
export const Rich = ({ children }: { children: string }) =>
  children.split("\n").map((line, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      {line.split(/\*([^*]+)\*/).map((part, j) => (j % 2 ? <em key={j}>{part}</em> : part))}
    </Fragment>
  ));
