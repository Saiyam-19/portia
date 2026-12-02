/*
 * One port call told end to end. Figures are the same illustrative Mumbai estimate the assistant
 * section uses (MV Ocean Pioneer, 32,450 GRT, 48 hours at Indira Dock), not a quotation.
 */

export type Line = { name: string; basis: string; ref: string; amount: number; doing: string };

export const LINES: Line[] = [
  { name: "Port dues", basis: "32,450 GRT × ₹1.92", ref: "SOR §2", amount: 62304, doing: "port dues" },
  { name: "Pilotage", basis: "In + out, 2 × ₹48,650", ref: "SOR §4", amount: 97300, doing: "pilotage" },
  { name: "Berth hire", basis: "48 h at Indira Dock", ref: "SOR §6", amount: 81618, doing: "berth hire" },
  { name: "Towage", basis: "4 tug movements", ref: "SOR §5", amount: 146000, doing: "towage" },
  { name: "Mooring", basis: "Moor and unmoor", ref: "SOR §7", amount: 17500, doing: "mooring" },
];

export const TOTAL = LINES.reduce((s, l) => s + l.amount, 0); // ₹4,04,722
export const JAIGARH = 358960;

export const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

export type Step = { key: "nomination" | "estimate" | "compare" | "proforma"; title: string; body: string };

export const STEPS: Step[] = [
  {
    key: "nomination",
    title: "Start from the nomination",
    body: "Paste the email as it came. Berthwise picks out the vessel, the port and the time alongside.",
  },
  {
    key: "estimate",
    title: "Priced from the schedule",
    body: "Port dues, pilotage, berth hire, towage and mooring, each traced to the clause it was read from.",
  },
  {
    key: "compare",
    title: "Compare before you commit",
    body: "Name a second port and the same vessel is priced against both schedules.",
  },
  {
    key: "proforma",
    title: "Ready for your principal",
    body: "The estimate becomes a proforma, line by line, before GST.",
  },
];
