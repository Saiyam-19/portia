// The harbour as a simulation, with no DOM: ships sailing in and berthing, each berth's discharge
// job (its own cranes or arms, so berths work at once), the swell, and where every moving part is.
// The engine draws it.

import { BERTHS, BOX, CONTAINERS, CRANE, CRANES, SHIPS } from "./scene";
import { type Approach, JOBS, type Job, approachAt, droppedAt, processRate, smoothstep } from "./timeline";

export type Phase = "waiting" | "approach" | "berthed" | "unloading" | "unloaded";

/** How far a hull rises once all its cargo is ashore (metres). */
const RISE = 1.5;

export interface ShipPose {
  /** Offset from its berth, world x and y. */
  dx: number;
  dy: number;
  vx: number;
  vy: number;
  heave: number;
  /** Hatch covers, 0 closed to 1 rolled open. */
  open: number;
  /** Loading arms, 0 stowed to 1 coupled. */
  reach: number;
}

export interface Pose {
  ships: ShipPose[];
  cranes: { x: number; y: number; z: number }[];
  /** Container corner positions (world), 3 per container. */
  boxes: Float64Array;
}

interface Running {
  plan: Job;
  tau: number;
  real: number;
}

export class Harbor {
  readonly pose: Pose;
  readonly phases: Phase[] = Array.from({ length: SHIPS }, () => "waiting" as Phase);
  started = false;
  reduced = false;
  /** Called when a ship's phase changes. */
  onPhase?: (ship: number, phase: Phase) => void;

  private clock = 0;
  private sailing = 0;
  private heaveUnload = new Float64Array(SHIPS);
  /** Ships asked for before they were alongside. */
  private queue: number[] = [];
  private jobs: (Running | null)[] = Array.from({ length: SHIPS }, () => null);

  /**
   * `timeLapse` speeds the middle of each job up (the hero, where a reader is waiting on a click);
   * without it everything runs at its nominal pace.
   */
  constructor(
    readonly approaches: Approach[],
    readonly timeLapse = true,
  ) {
    this.pose = {
      ships: BERTHS.map(() => ({ dx: 0, dy: 0, vx: 0, vy: 0, heave: 0, open: 0, reach: 0 })),
      cranes: CRANES.map(({ home }) => ({ x: home, y: CRANE.parkY, z: CRANE.parkZ })),
      boxes: new Float64Array(CONTAINERS.length * 3),
    };
    this.advance(0);
  }

  start() {
    this.started = true;
  }

  /** Asks for ship k to be discharged: one-way, held until it is alongside. */
  request(k: number) {
    if (this.phases[k] === "unloaded" || this.jobs[k] || this.queue.includes(k)) return false;
    this.queue.push(k);
    return true;
  }

  private setPhase(k: number, phase: Phase) {
    if (this.phases[k] === phase) return;
    this.phases[k] = phase;
    this.onPhase?.(k, phase);
  }

  advance(dt: number) {
    this.clock += dt;
    if (this.started) this.sailing += dt;
    const { pose } = this;
    // Ships: sail in, berth.
    for (let k = 0; k < SHIPS; k++) {
      const a = this.approaches[k]!;
      const t = this.reduced && this.started ? a.berthedAt : this.sailing - a.delay;
      if (this.started && this.phases[k] === "waiting") this.setPhase(k, "approach");
      if (this.phases[k] === "approach" && t >= a.berthedAt) this.setPhase(k, "berthed");
      Object.assign(pose.ships[k]!, approachAt(a, t));
    }
    // Jobs: each berth has its own gear, so any ship alongside that was asked for starts at once.
    this.queue = this.queue.filter((k) => {
      if (this.phases[k] !== "berthed") return true;
      this.jobs[k] = { plan: JOBS[k]!, tau: 0, real: 0 };
      this.setPhase(k, "unloading");
      return false;
    });
    for (const job of this.jobs) {
      if (!job) continue;
      job.real += dt;
      const rate = this.timeLapse ? processRate(job.plan, job.real, job.tau) : 1;
      job.tau = this.reduced ? job.plan.end : Math.min(job.plan.end, job.tau + rate * dt);
    }
    // Each hull rises as its cargo goes ashore, under a slow swell of a few centimetres.
    for (let k = 0; k < SHIPS; k++) {
      const job = this.jobs[k];
      const units = JOBS[k]!.drops.length;
      const done = this.phases[k] === "unloaded" || (job && job.tau >= job.plan.end);
      const ashore = done ? units : job ? droppedAt(job.plan, job.tau) : 0;
      const target = (RISE * ashore) / units;
      const h = this.heaveUnload;
      h[k] = this.reduced ? target : h[k]! + (target - h[k]!) * (1 - Math.exp(-dt / 0.9));
      const sinceBerth = this.sailing - this.approaches[k]!.delay - (this.approaches[k]!.berthedAt - 4);
      const swell = this.reduced ? 0 : smoothstep(0, 4, sinceBerth) * (0.11 * Math.sin(((this.clock + k * 2.3) / 6.4) * Math.PI * 2) + 0.045 * Math.sin(((this.clock + k * 1.1) / 2.7) * Math.PI * 2 + 1));
      const ship = pose.ships[k]!;
      // Quantised to 2 cm (under 0.1 px): the idle swell then repaints every ~10th frame.
      ship.heave = Math.round((h[k]! + swell) / 0.02) * 0.02;
      ship.open = job?.plan.covers?.at(job.tau, 0) ?? 0;
      ship.reach = job?.plan.arms?.at(job.tau, 0) ?? 0;
    }
    // Cranes: at home, or wherever their berth's job has them.
    pose.cranes.forEach((crane, c) => {
      const job = this.jobs.find((j) => j?.plan.cranes.has(c));
      const plan = job?.plan.cranes.get(c);
      if (!job || !plan) {
        crane.x = CRANES[c]!.home;
        crane.y = CRANE.parkY;
        crane.z = CRANE.parkZ;
        return;
      }
      const heave = pose.ships[job.plan.ship]!.heave;
      crane.x = plan.x.at(job.tau, heave);
      crane.y = plan.y.at(job.tau, heave);
      crane.z = plan.z.at(job.tau, heave);
    });
    // Boxes: aboard, on a spreader, or ashore behind their berth.
    const B = pose.boxes;
    CONTAINERS.forEach((box, i) => {
      const k = box.ship;
      const ship = pose.ships[k]!;
      const berth = BERTHS[k]!;
      const job = this.jobs[k];
      let x = berth + ship.dx + box.home.x;
      let y = box.home.y + ship.dy;
      let z = box.home.z + ship.heave;
      const ashore = this.phases[k] === "unloaded";
      const plan = job?.plan.boxes.get(i);
      if (ashore || (plan && job!.tau >= plan.drop)) {
        x = berth + box.yard.x;
        y = box.yard.y;
        z = box.yard.z;
      } else if (plan && job!.tau >= plan.pick) {
        const crane = pose.cranes[plan.crane]!;
        x = crane.x - BOX.l / 2;
        y = crane.y - BOX.w / 2;
        z = crane.z - BOX.h;
      }
      B[i * 3] = x;
      B[i * 3 + 1] = y;
      B[i * 3 + 2] = z;
    });
    this.jobs.forEach((job, k) => {
      if (job && job.tau >= job.plan.end) {
        this.setPhase(k, "unloaded");
        this.jobs[k] = null;
      }
    });
  }
}
