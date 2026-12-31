import { randomUUID } from "node:crypto";
import { readlinkSync, readFileSync, statfsSync } from "node:fs";
import { arch, platform } from "node:os";
import { z } from "zod";
import {
  categories,
  device,
  policy,
  sample,
  type Category,
  type Device,
  type Sample,
  type Policy,
} from "../../shared/devices";
import { systemResourceProbe } from "../orchestrator/resources";
import type { Store } from "../store";

export function localSample(path: string): Sample {
  const m = systemResourceProbe();
  const result: Sample = {
    os: platform(),
    arch: arch(),
    cores: m.cpuCount,
    totalMB: m.totalMemoryMB,
    freeMB: m.availableMemoryMB,
    load: m.loadPerCore,
    rssMB: Math.ceil(process.memoryUsage().rss / 1048576),
    tools: [],
    providers: [],
  };
  try {
    const fs = statfsSync(path);
    result.diskMB = Math.floor((fs.bavail * fs.bsize) / 1048576);
  } catch {
    /* Unknown disk capacity blocks disk reservations. */
  }
  if (platform() === "linux")
    try {
      const info = readFileSync("/proc/meminfo", "utf8");
      const kb = (key: string) =>
        Number(info.match(new RegExp("^" + key + ":\\s+(\\d+)", "m"))?.[1]);
      const available = kb("MemAvailable");
      if (Number.isFinite(available))
        result.freeMB = Math.floor(available / 1024);
      const used = kb("SwapTotal") - kb("SwapFree");
      if (Number.isFinite(used)) result.swapUsedMB = Math.ceil(used / 1024);
    } catch {
      /* Optional on restricted hosts. */
    }
  if (platform() === "linux") {
    const sensor = (file: string) => {
      try {
        const value = readFileSync(file, "utf8").trim();
        if (/^\d+$/.test(value)) return Number(value);
      } catch {
        /* Unavailable sensor. */
      }
    };
    const battery = sensor("/sys/class/power_supply/BAT0/capacity");
    if (battery !== undefined && battery <= 100) result.battery = battery;
    for (let i = 0; i < 8; i++) {
      const root = "/sys/class/thermal/thermal_zone" + i;
      try {
        if (
          !/^(x86_pkg_temp|cpu-thermal)$/.test(
            readFileSync(root + "/type", "utf8").trim(),
          )
        )
          continue;
      } catch {
        continue;
      }
      const temperature = sensor(root + "/temp");
      if (temperature !== undefined) result.temperature = temperature / 1000;
      break;
    }
  }
  return result;
}
export type Demand = {
  project: string;
  category: Category;
  mode?: Policy["mode"];
  memoryMB: number;
  diskMB?: number;
  gpuMB?: number;
  provider?: string;
  tools?: string[];
  // A candidate constrains routing but only an explicit assignment satisfies manual mode.
  candidateId?: string;
  accountKeys?: string[];
  deviceId?: string;
  localOnly?: boolean;
  durationSeconds?: number;
};
export function eligible(d: Device, s: Sample, job: Demand, now: number) {
  const p = d.policy,
    mode = job.mode ?? p.mode;
  if (
    [job.memoryMB, job.diskMB ?? 0, job.gpuMB ?? 0].some(
      (v) => !Number.isSafeInteger(v) || v < 0,
    ) ||
    !Number.isSafeInteger(job.durationSeconds ?? 60) ||
    (job.durationSeconds ?? 60) < 1
  )
    return false;
  if (
    d.state !== "enabled" ||
    !d.roles.includes("worker") ||
    d.trust !== (d.local ? "local" : "trusted") ||
    (job.candidateId && job.candidateId !== d.id) ||
    (job.deviceId && job.deviceId !== d.id) ||
    ((p.mode === "manual" || mode === "manual") && !job.deviceId)
  )
    return false;
  if (
    !d.local &&
    (job.localOnly !== false ||
      !d.projects.includes(job.project) ||
      !p.idleSharing)
  )
    return false;
  if (
    (job.provider && !s.providers.includes(job.provider)) ||
    job.tools?.some((t) => !s.tools.includes(t))
  )
    return false;
  if (
    s.freeMB - job.memoryMB < p.reserveMB ||
    s.load > p.maxLoad ||
    (job.diskMB && (s.diskMB ?? 0) < job.diskMB) ||
    (job.gpuMB && (s.gpuMB ?? 0) < job.gpuMB)
  )
    return false;
  if (
    p.mode === "idle" ||
    p.mode === "overnight" ||
    mode === "idle" ||
    mode === "overnight" ||
    !d.local ||
    job.category === "background" ||
    job.category === "maintenance"
  ) {
    if (
      !p.idleSharing ||
      !p.allowed.includes(job.category) ||
      (s.idleSeconds ?? -1) < p.idleMinutes * 60 ||
      (p.requireAC && s.onBattery !== false) ||
      (job.durationSeconds ?? 60) > p.durationSeconds ||
      (p.minimumBattery !== undefined &&
        (s.battery ?? -1) < p.minimumBattery) ||
      (p.maxTemperature !== undefined &&
        (s.temperature ?? Infinity) > p.maxTemperature)
    )
      return false;
    if (p.mode === "overnight" || mode === "overnight") {
      const h = new Date(now).getHours();
      if (
        !(p.start < p.end
          ? h >= p.start && h < p.end
          : h >= p.start || h < p.end)
      )
        return false;
    }
  }
  return true;
}
function pidNamespace() {
  try {
    return readlinkSync("/proc/self/ns/pid");
  } catch {
    return undefined;
  }
}
const owner = z.strictObject({
  pid: z.int().positive(),
  namespace: z.string().max(80),
});
type Owner = z.infer<typeof owner>;
function exited(previous: Owner) {
  if (previous.namespace !== pidNamespace()) return false;
  try {
    process.kill(previous.pid, 0);
    return false;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ESRCH";
  }
}
const remoteReceipt = z.strictObject({
  deviceId: z.uuid(),
  attemptId: z.uuid(),
  epoch: z.int().nonnegative(),
  status: z.enum(["completed", "failed", "cancelled"]),
});
export type RemoteLookup = (
  deviceId: string,
  attemptId: string,
) => Promise<unknown>;
const lease = z.strictObject({
  accountKeys: z
    .array(z.string().regex(/^[a-f0-9]{64}$/))
    .max(512)
    .optional(),
  localCall: owner.optional(),
  id: z.uuid(),
  key: z.string().min(1).max(512),
  deviceId: z.uuid(),
  epoch: z.int(),
  memoryMB: z.int().nonnegative(),
  category: categories,
  expires: z.number(),
});
export type DeviceLease = z.infer<typeof lease>;
const state = z.strictObject({
  devices: z.array(device).max(64),
  leases: z.array(lease).max(192),
});
type State = z.infer<typeof state>;
const dbKey = "infrastructure:v1";
export class DeviceRegistry {
  private samples = new Map<string, { at: number; sample: Sample }>();
  private cached?: { at: number; sample: Sample };
  readonly localId: string;
  constructor(
    private db: Pick<Store, "rows" | "run" | "transaction">,
    private probe: () => Sample,
    private now = Date.now,
  ) {
    const local = device.parse({
      id: randomUUID(),
      local: true,
      trust: "local",
      name: "This computer",
      roles: ["coordinator", "worker", "client"],
      state: "enabled",
      projects: [],
      policy: policy.parse({
        reserveMB: this.probe().totalMB < 4096 ? 256 : 1024,
      }),
      epoch: 0,
    });
    db.run(
      "INSERT OR IGNORE INTO settings VALUES(?,?)",
      dbKey,
      JSON.stringify({ devices: [local], leases: [] }),
    );
    this.localId = this.read().devices.find((d) => d.local)!.id;
  }
  private read() {
    return state.parse(
      JSON.parse(
        String(
          this.db.rows("SELECT value FROM settings WHERE key=?", dbKey)[0]
            .value,
        ),
      ),
    );
  }
  private change<T>(update: (s: State) => T) {
    return this.db.transaction(() => {
      const s = this.read();
      const result = update(s);
      this.db.run(
        "UPDATE settings SET value=? WHERE key=?",
        JSON.stringify(state.parse(s)),
        dbKey,
      );
      return result;
    });
  }
  get local() {
    return this.read().devices.find((d) => d.local)!;
  }
  list() {
    return this.read();
  }
  view() {
    const now = this.now();
    if (!this.cached || now - this.cached.at >= 5000)
      this.cached = { at: now, sample: this.probe() };
    const s = this.read();
    return {
      device: s.devices.find((d) => d.local)!,
      sample: this.cached.sample,
      heartbeat: this.cached.at,
      active: s.leases.filter((l) => l.deviceId === this.localId).length,
    };
  }
  register(name: string) {
    const entry = device.parse({
      id: randomUUID(),
      name,
      local: false,
      roles: [],
      projects: [],
      trust: "pending",
      state: "disabled",
      epoch: 0,
      policy: {},
    });
    this.change((s) => s.devices.push(entry));
    return entry;
  }
  // Host-only pairing callback. The renderer never supplies a trust assertion.
  async pair(id: string, verify: (id: string) => Promise<boolean>) {
    const prior = this.read().devices.find((d) => d.id === id);
    if (!prior || prior.trust !== "pending" || (await verify(id)) !== true)
      throw Error("Device pairing failed.");
    return this.change((s) => {
      const d = s.devices.find((v) => v.id === id);
      if (!d || d.trust !== "pending" || d.epoch !== prior.epoch)
        throw Error("Pairing expired.");
      d.trust = "trusted";
      return ++d.epoch;
    });
  }
  configure(
    id: string,
    patch: Partial<
      Pick<Device, "name" | "roles" | "projects" | "policy" | "state">
    >,
  ) {
    const changes = device
      .pick({
        name: true,
        roles: true,
        projects: true,
        policy: true,
        state: true,
      })
      .partial()
      .parse(patch);
    return this.change((s) => {
      const d = s.devices.find((v) => v.id === id);
      if (
        !d ||
        d.trust === "revoked" ||
        d.trust === "pending" ||
        (d.local && (changes.roles || changes.projects))
      )
        throw Error("Device unavailable.");
      const withdrawn =
        !d.local &&
        (changes.state === "disabled" ||
          changes.state === "maintenance" ||
          !!changes.policy);
      Object.assign(d, changes);
      if (withdrawn || changes.roles || changes.projects) {
        this.samples.delete(id);
        d.epoch++;
      }
      return d.epoch;
    });
  }
  revoke(id: string) {
    this.change((s) => {
      const d = s.devices.find((v) => v.id === id);
      if (!d || d.local) throw Error("Unknown worker.");
      d.state = "disabled";
      d.trust = "revoked";
      d.epoch++;
    });
    this.samples.delete(id);
  }
  remove(id: string) {
    this.change((s) => {
      const d = s.devices.find((v) => v.id === id);
      if (
        !d ||
        d.local ||
        d.trust === "trusted" ||
        s.leases.some((l) => l.deviceId === id)
      )
        throw Error("Revoke and reconcile this worker first.");
      s.devices = s.devices.filter((v) => v.id !== id);
    });
    this.samples.delete(id);
  }
  heartbeat(id: string, epoch: number, raw: Sample) {
    const d = this.read().devices.find((v) => v.id === id);
    if (!d || d.trust !== "trusted" || d.epoch !== epoch)
      throw Error("Stale heartbeat.");
    this.samples.set(id, { at: this.now(), sample: sample.parse(raw) });
  }
  private choices(s: State, job: Demand) {
    // A different worker or profile is not proof that the first call ended.
    if ((job.accountKeys?.length ?? 0) > 512) return [];
    if (
      job.accountKeys?.length &&
      s.leases.some(
        (l) =>
          l.deviceId !== this.localId &&
          l.accountKeys?.some((k) => job.accountKeys!.includes(k)),
      )
    )
      return [];
    const now = this.now();
    return s.devices
      .flatMap((d) => {
        const observed = d.local
          ? { at: now, sample: this.probe() }
          : this.samples.get(d.id);
        if (!observed || observed.at > now || now - observed.at > 30000)
          return [];
        const active = s.leases.filter((l) => l.deviceId === d.id);
        const heavy = (c: Category) =>
          c === "build" || c === "testing" || c === "inference";
        if (
          active.length >=
            (job.mode === "eco" || d.policy.mode === "eco"
              ? 1
              : d.policy.maxWorkers) ||
          (heavy(job.category) && active.some((l) => heavy(l.category)))
        )
          return [];
        const m = observed.sample;
        if (
          !eligible(
            d,
            {
              ...m,
              freeMB: m.freeMB - active.reduce((n, l) => n + l.memoryMB, 0),
            },
            job,
            now,
          )
        )
          return [];
        return [
          {
            id: d.id,
            epoch: d.epoch,
            score: active.length * 100 + m.load * 10 + (m.latencyMs ?? 0) / 10,
          },
        ];
      })
      .sort((a, b) => a.score - b.score);
  }
  select(job: Demand) {
    return this.choices(this.read(), job)[0]?.id;
  }
  // Only the local coordinator slot belongs to this process. A stopped
  // process proves nothing about the outcome of an upstream request.
  reconcileLocalCalls(confirmedExit: (previous: Owner) => boolean = exited) {
    const stale = this.read().leases.filter(
      (l) =>
        l.deviceId === this.localId &&
        l.localCall &&
        confirmedExit(l.localCall),
    );
    for (const attempt of stale) this.finish(attempt);
  }
  acquireCall(key: string, project: string, durationSeconds: number) {
    const namespace = pidNamespace();
    return this.reserve(
      key,
      {
        category: "interactive",
        project,
        memoryMB: 8,
        durationSeconds,
        candidateId: this.localId,
      },
      namespace ? { pid: process.pid, namespace } : undefined,
    );
  }
  acquire(key: string, job: Demand) {
    return this.reserve(key, job);
  }
  private reserve(key: string, job: Demand, localCall?: Owner) {
    return this.change((s) => {
      if (s.leases.some((l) => l.key === key)) return;
      const target = this.choices(s, job)[0];
      if (!target) return;
      const entry = lease.parse({
        accountKeys: job.accountKeys,
        localCall,
        id: randomUUID(),
        key,
        deviceId: target.id,
        epoch: target.epoch,
        category: job.category,
        memoryMB: job.memoryMB,
        expires: this.now() + 1000 * (job.durationSeconds ?? 60),
      });
      s.leases.push(entry);
      return entry;
    });
  }
  // Only a host-owned authenticated transport can provide receipts. A lookup
  // never resubmits a task or reconstructs a result from a terminal status.
  async reconcileRemote(attemptId: string, lookup: RemoteLookup) {
    const prior = this.read().leases.find(
      (l) => l.id === attemptId && l.deviceId !== this.localId,
    );
    if (!prior) return false;
    let raw: unknown;
    try {
      raw = await lookup(prior.deviceId, prior.id);
    } catch {
      return false;
    }
    if (!this.matchesRemote(prior, raw)) return false;
    return this.change((s) => {
      const i = s.leases.findIndex(
        (l) =>
          l.id === prior.id &&
          l.deviceId === prior.deviceId &&
          l.epoch === prior.epoch &&
          l.key === prior.key,
      );
      if (i < 0) return false;
      s.leases.splice(i, 1);
      return true;
    });
  }
  matchesRemote(attempt: DeviceLease, raw: unknown) {
    const result = remoteReceipt.safeParse(raw);
    return result.success &&
      attempt.deviceId !== this.localId &&
      result.data.attemptId === attempt.id &&
      result.data.deviceId === attempt.deviceId &&
      result.data.epoch === attempt.epoch
      ? result.data.status
      : undefined;
  }
  // Expiry is uncertain. Only an observed terminal attempt can release its own slot.
  finish(attempt: DeviceLease) {
    return this.change((s) => {
      const i = s.leases.findIndex(
        (l) =>
          l.id === attempt.id &&
          l.key === attempt.key &&
          l.deviceId === attempt.deviceId &&
          l.epoch === attempt.epoch,
      );
      if (i < 0) return false;
      const [l] = s.leases.splice(i, 1);
      const d = s.devices.find((v) => v.id === l.deviceId);
      return (
        !!d &&
        d.epoch === l.epoch &&
        d.trust !== "revoked" &&
        this.now() < l.expires
      );
    });
  }
}
