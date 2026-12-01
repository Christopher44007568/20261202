import type {
  ParallelBatch,
  PlanAnalysis,
  PlanStep,
  PlannerData,
  Resource,
  ResourceConflict,
  ResourceRequirement,
  ScheduledStep,
} from './types';

interface Booking {
  stepId: string;
  start: number;
  finish: number;
  amount: number;
}

interface ConflictProbe {
  resourceId: string;
  at: number;
  demand: number;
  capacity: number;
  blockerIds: string[];
}

const stepOrder = (a: PlanStep, b: PlanStep): number => a.code.localeCompare(b.code) || a.id.localeCompare(b.id);

function findStageMap(steps: PlanStep[]): { stages: Map<string, number>; cyclicStepIds: string[] } {
  const byId = new Map(steps.map((step) => [step.id, step]));
  const stages = new Map<string, number>();
  const visiting = new Set<string>();
  const cyclic = new Set<string>();

  const visit = (step: PlanStep): number => {
    const known = stages.get(step.id);
    if (known !== undefined) return known;
    if (visiting.has(step.id)) {
      cyclic.add(step.id);
      return 0;
    }
    visiting.add(step.id);
    let stage = 0;
    for (const prerequisiteId of step.prerequisites) {
      const prerequisite = byId.get(prerequisiteId);
      if (prerequisite) stage = Math.max(stage, visit(prerequisite) + 1);
    }
    visiting.delete(step.id);
    stages.set(step.id, stage);
    return stage;
  };

    for (const step of steps) visit(step);
  return { stages, cyclicStepIds: [...cyclic] };
}

function buildActiveGraph(data: PlannerData): {
  active: PlanStep[];
  effectivePrerequisites: Map<string, string[]>;
  successors: Map<string, string[]>;
  overlooked: Map<string, string[]>;
  invalid: string[];
  cyclic: string[];
} {
  const knownIds = new Set(data.steps.map((step) => step.id));
  const cancelled = new Set(data.steps.filter((step) => step.status === 'cancelled').map((step) => step.id));
  const active = data.steps.filter((step) => step.status === 'planned');
  const effectivePrerequisites = new Map<string, string[]>();
  const successors = new Map<string, string[]>();
  const overlooked = new Map<string, string[]>();
  const invalid: string[] = [];

  for (const step of active) {
    const valid: string[] = [];
    const ignored: string[] = [];
    for (const prerequisiteId of step.prerequisites) {
      if (!knownIds.has(prerequisiteId)) {
        invalid.push(`${step.code} 引用了不存在的前置步骤 ${prerequisiteId}`);
        ignored.push(prerequisiteId);
      } else if (cancelled.has(prerequisiteId)) {
        ignored.push(prerequisiteId);
      } else if (prerequisiteId !== step.id) {
        valid.push(prerequisiteId);
      }
    }
    effectivePrerequisites.set(step.id, valid);
    overlooked.set(step.id, ignored);
    successors.set(step.id, []);
  }

  for (const step of active) {
    for (const prerequisiteId of effectivePrerequisites.get(step.id) ?? []) {
      const next = successors.get(prerequisiteId) ?? [];
      if (!next.includes(step.id)) next.push(step.id);
      successors.set(prerequisiteId, next);
    }
  }

  const stageInfo = findStageMap(data.steps);
  return {
    active,
    effectivePrerequisites,
    successors,
    overlooked,
    invalid,
    cyclic: stageInfo.cyclicStepIds,
  };
}

function computePriorities(
  active: PlanStep[],
  successors: Map<string, string[]>,
): Map<string, number> {
  const byId = new Map(active.map((step) => [step.id, step]));
  const priorities = new Map<string, number>();
  const visiting = new Set<string>();

  const visit = (step: PlanStep): number => {
    const known = priorities.get(step.id);
    if (known !== undefined) return known;
    if (visiting.has(step.id)) return step.duration;
    visiting.add(step.id);
    let longest = 0;
    for (const successorId of successors.get(step.id) ?? []) {
      const successor = byId.get(successorId);
      if (successor) longest = Math.max(longest, visit(successor));
    }
    visiting.delete(step.id);
    const priority = step.duration + longest;
    priorities.set(step.id, priority);
    return priority;
  };

  for (const step of active) visit(step);
  return priorities;
}

function topologicalOrder(
  active: PlanStep[],
  prerequisites: Map<string, string[]>,
  successors: Map<string, string[]>,
  priorities: Map<string, number>,
): PlanStep[] {
  const indegree = new Map(active.map((step) => [step.id, (prerequisites.get(step.id) ?? []).length]));
  const ready = active.filter((step) => (indegree.get(step.id) ?? 0) === 0);
  const order: PlanStep[] = [];

  while (ready.length > 0) {
    ready.sort(
      (a, b) =>
        (priorities.get(b.id) ?? b.duration) - (priorities.get(a.id) ?? a.duration) || stepOrder(a, b),
    );
    const next = ready.shift();
    if (!next) break;
    order.push(next);
    for (const successorId of successors.get(next.id) ?? []) {
      const remaining = (indegree.get(successorId) ?? 0) - 1;
      indegree.set(successorId, remaining);
      if (remaining === 0) {
        const successor = active.find((step) => step.id === successorId);
        if (successor) ready.push(successor);
      }
    }
  }

  if (order.length !== active.length) {
    const placed = new Set(order.map((step) => step.id));
    order.push(...active.filter((step) => !placed.has(step.id)).sort(stepOrder));
  }
  return order;
}

function findConflictProbe(
  resource: Resource,
  requirement: ResourceRequirement,
  bookings: Booking[],
  start: number,
  duration: number,
): ConflictProbe | null {
  if (requirement.amount <= 0) return null;
  const finish = start + duration;
  const relevant = bookings
    .filter((booking) => booking.start < finish && booking.finish > start)
    .sort((a, b) => a.start - b.start || a.finish - b.finish);
  if (relevant.length === 0) {
    return requirement.amount > resource.capacity
      ? {
          resourceId: resource.id,
          at: start,
          demand: requirement.amount,
          capacity: resource.capacity,
          blockerIds: [],
        }
      : null;
  }

  const boundaries = new Set<number>([start, finish]);
  for (const booking of relevant) {
    if (booking.start > start && booking.start < finish) boundaries.add(booking.start);
    if (booking.finish > start && booking.finish < finish) boundaries.add(booking.finish);
  }
  const points = [...boundaries].sort((a, b) => a - b);

  for (let index = 0; index < points.length - 1; index += 1) {
    const segmentStart = points[index];
    const segmentFinish = points[index + 1];
    if (segmentStart === undefined || segmentFinish === undefined) continue;
    const blockers = relevant.filter(
      (booking) => booking.start < segmentFinish && booking.finish > segmentStart,
    );
    const current = blockers.reduce((sum, booking) => sum + booking.amount, 0);
    if (current + requirement.amount > resource.capacity) {
      return {
        resourceId: resource.id,
        at: segmentStart,
        demand: current + requirement.amount,
        capacity: resource.capacity,
        blockerIds: blockers.map((booking) => booking.stepId),
      };
    }
  }
  return null;
}

function earliestResourceSlot(
  step: PlanStep,
  readyAt: number,
  resourceById: Map<string, Resource>,
  bookings: Map<string, Booking[]>,
): { start: number; probe: ConflictProbe | null; hardConflict: boolean } {
  const requirements = step.resources
    .map((requirement) => ({
      requirement,
      resource: resourceById.get(requirement.resourceId),
    }))
    .filter((entry): entry is { requirement: ResourceRequirement; resource: Resource } =>
      Boolean(entry.resource),
    );

  for (const { requirement, resource } of requirements) {
    if (requirement.amount > resource.capacity) {
      return {
        start: readyAt,
        hardConflict: true,
        probe: {
          resourceId: resource.id,
          at: readyAt,
          demand: requirement.amount,
          capacity: resource.capacity,
          blockerIds: [],
        },
      };
    }
  }

  let candidate = readyAt;
  let firstProbe: ConflictProbe | null = null;
  for (let guard = 0; guard < 1000; guard += 1) {
    let blockingProbe: ConflictProbe | null = null;
    for (const { requirement, resource } of requirements) {
      const probe = findConflictProbe(
        resource,
        requirement,
        bookings.get(resource.id) ?? [],
        candidate,
        step.duration,
      );
      if (probe) {
        blockingProbe = probe;
        if (!firstProbe) firstProbe = probe;
        break;
      }
    }
    if (!blockingProbe) return { start: candidate, probe: firstProbe, hardConflict: false };

    const relevant = bookings.get(blockingProbe.resourceId) ?? [];
    const freeTimes = relevant
      .filter((booking) => booking.start < candidate + step.duration && booking.finish > candidate)
      .map((booking) => booking.finish)
      .filter((finish) => finish > candidate);
    const next = freeTimes.length > 0 ? Math.min(...freeTimes) : candidate + 1;
    candidate = Math.max(candidate + 1, next);
  }
  return { start: candidate, probe: firstProbe, hardConflict: false };
}

function computeResourcePeaks(
  resources: Resource[],
  bookings: Map<string, Booking[]>,
): Map<string, number> {
  const peaks = new Map(resources.map((resource) => [resource.id, 0]));
  for (const resource of resources) {
    const entries = (bookings.get(resource.id) ?? []).sort(
      (a, b) => a.start - b.start || a.finish - b.finish,
    );
    const points = new Set<number>();
    for (const entry of entries) {
      points.add(entry.start);
      points.add(entry.finish);
    }
    const sorted = [...points].sort((a, b) => a - b);
    for (let index = 0; index < sorted.length; index += 1) {
      const at = sorted[index];
      if (at === undefined) continue;
      const activeUsage = entries
        .filter((entry) => entry.start <= at && entry.finish > at)
        .reduce((sum, entry) => sum + entry.amount, 0);
      peaks.set(resource.id, Math.max(peaks.get(resource.id) ?? 0, activeUsage));
    }
  }
  return peaks;
}

export function analyzePlan(data: PlannerData): PlanAnalysis {
  const graph = buildActiveGraph(data);
  const allById = new Map(data.steps.map((step) => [step.id, step]));
  const resourceById = new Map(data.resources.map((resource) => [resource.id, resource]));
  const stages = findStageMap(data.steps).stages;
  const priorities = computePriorities(graph.active, graph.successors);
  const bookings = new Map<string, Booking[]>(data.resources.map((resource) => [resource.id, []]));
  const conflicts: ResourceConflict[] = [];
  const records = new Map<string, ScheduledStep>();

  const indegree = new Map(
    graph.active.map((step) => [step.id, (graph.effectivePrerequisites.get(step.id) ?? []).length]),
  );
  const ready = graph.active.filter((step) => (indegree.get(step.id) ?? 0) === 0);

  while (ready.length > 0) {
    ready.sort(
      (a, b) =>
        (priorities.get(b.id) ?? b.duration) - (priorities.get(a.id) ?? a.duration) || stepOrder(a, b),
    );
    const step = ready.shift();
    if (!step) break;

    const prerequisites = graph.effectivePrerequisites.get(step.id) ?? [];
    const readyAt = prerequisites.reduce(
      (latest, prerequisiteId) => Math.max(latest, records.get(prerequisiteId)?.finish ?? 0),
      0,
    );
    const slot = earliestResourceSlot(step, readyAt, resourceById, bookings);
    const wait = Math.max(0, slot.start - readyAt);
    const conflictingResourceIds: string[] = [];

    if (slot.hardConflict && slot.probe) {
      conflictingResourceIds.push(slot.probe.resourceId);
      conflicts.push({
        resourceId: slot.probe.resourceId,
        stepId: step.id,
        at: readyAt,
        wait: 0,
        demand: slot.probe.demand,
        capacity: slot.probe.capacity,
        blockerIds: slot.probe.blockerIds,
        severity: 'capacity',
      });
    } else if (slot.probe && wait > 0) {
      conflictingResourceIds.push(slot.probe.resourceId);
      conflicts.push({
        resourceId: slot.probe.resourceId,
        stepId: step.id,
        at: readyAt,
        wait,
        demand: slot.probe.demand,
        capacity: slot.probe.capacity,
        blockerIds: slot.probe.blockerIds,
        severity: 'queue',
      });
    }

    for (const requirement of step.resources) {
      const list = bookings.get(requirement.resourceId);
      if (!list || !resourceById.has(requirement.resourceId)) continue;
      list.push({
        stepId: step.id,
        start: slot.start,
        finish: slot.start + step.duration,
        amount: requirement.amount,
      });
    }

    records.set(step.id, {
      step,
      start: slot.start,
      finish: slot.start + step.duration,
      readyAt,
      wait,
      stage: stages.get(step.id) ?? 0,
      cancelled: false,
      overlookedPrerequisites: graph.overlooked.get(step.id) ?? [],
      conflictResourceIds: conflictingResourceIds,
    });

    for (const successorId of graph.successors.get(step.id) ?? []) {
      const remaining = (indegree.get(successorId) ?? 0) - 1;
      indegree.set(successorId, remaining);
      if (remaining === 0) {
        const successor = graph.active.find((candidate) => candidate.id === successorId);
        if (successor) ready.push(successor);
      }
    }
  }

  const scheduled: ScheduledStep[] = [];
  for (const step of data.steps) {
    if (step.status === 'cancelled') {
      const declaredPrerequisites = step.prerequisites
        .map((id) => records.get(id))
        .filter((record): record is ScheduledStep => Boolean(record));
      const start = declaredPrerequisites.reduce((latest, record) => Math.max(latest, record.finish), 0);
      scheduled.push({
        step,
        start,
        finish: start,
        readyAt: start,
        wait: 0,
        stage: stages.get(step.id) ?? 0,
        cancelled: true,
        overlookedPrerequisites: [],
        conflictResourceIds: [],
      });
      continue;
    }

    const record = records.get(step.id);
    if (record) {
      scheduled.push(record);
      continue;
    }

    scheduled.push({
      step,
      start: 0,
      finish: step.duration,
      readyAt: 0,
      wait: 0,
      stage: stages.get(step.id) ?? 0,
      cancelled: false,
      overlookedPrerequisites: graph.overlooked.get(step.id) ?? [],
      conflictResourceIds: [],
    });
  }

  scheduled.sort((a, b) => a.stage - b.stage || a.start - b.start || stepOrder(a.step, b.step));
  const byId = new Map(scheduled.map((record) => [record.step.id, record]));
  const resourcePeaks = computeResourcePeaks(data.resources, bookings);

  const batches: ParallelBatch[] = [];
  for (const stage of [...new Set(scheduled.map((record) => record.stage))].sort((a, b) => a - b)) {
    const steps = scheduled.filter((record) => record.stage === stage);
    const activeSteps = steps.filter((record) => !record.cancelled);
    const timingSteps = activeSteps.length > 0 ? activeSteps : steps;
    batches.push({
      index: stage,
      steps,
      start: Math.min(...timingSteps.map((record) => record.start)),
      finish: Math.max(...timingSteps.map((record) => record.finish)),
      activeCount: activeSteps.length,
      cancelledCount: steps.length - activeSteps.length,
    });
  }

  let terminal: ScheduledStep | undefined;
  for (const record of scheduled) {
    if (record.cancelled) continue;
    if (
      !terminal ||
      record.finish > terminal.finish ||
      (record.finish === terminal.finish && stepOrder(record.step, terminal.step) < 0)
    ) {
      terminal = record;
    }
  }

  const criticalPath: string[] = [];
  if (terminal) {
    let cursor: ScheduledStep | undefined = terminal;
    const guard = new Set<string>();
    while (cursor && !guard.has(cursor.step.id)) {
      guard.add(cursor.step.id);
      criticalPath.unshift(cursor.step.id);
      const prerequisites = graph.effectivePrerequisites.get(cursor.step.id) ?? [];
      let driver: ScheduledStep | undefined;
      for (const prerequisiteId of prerequisites) {
        const candidate = byId.get(prerequisiteId);
        if (
          candidate &&
          (!driver ||
            candidate.finish > driver.finish ||
            (candidate.finish === driver.finish && stepOrder(candidate.step, driver.step) < 0))
        ) {
          driver = candidate;
        }
      }
      cursor = driver;
    }
  }

  const criticalEdges = new Set<string>();
  for (let index = 0; index < criticalPath.length - 1; index += 1) {
    const from = criticalPath[index];
    const to = criticalPath[index + 1];
    if (from && to) criticalEdges.add(`${from}->${to}`);
  }

  return {
    scheduled,
    byId,
    batches,
    conflicts,
    criticalPath,
    criticalEdges,
    projectDuration: terminal?.finish ?? 0,
    invalidDependencies: graph.invalid,
    cyclicStepIds: graph.cyclic,
    resourcePeaks,
  };
}

export function formatMinutes(minutes: number): string {
  const rounded = Math.max(0, Math.round(minutes));
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  if (hours === 0) return `${rest} min`;
  return `${hours} h ${rest.toString().padStart(2, '0')} min`;
}

export function getDescendantIds(data: PlannerData, stepId: string): string[] {
  const found = new Set<string>();
  const queue: string[] = [];
  for (const step of data.steps) {
    if (step.prerequisites.includes(stepId)) queue.push(step.id);
  }
  while (queue.length > 0) {
    const id = queue.shift();
    if (!id || found.has(id)) continue;
    found.add(id);
    for (const step of data.steps) {
      if (step.prerequisites.includes(id) && !found.has(step.id)) queue.push(step.id);
    }
  }
  return [...found];
}

export function buildDisplayEdges(
  data: PlannerData,
  analysis: PlanAnalysis,
): { from: string; to: string; waived: boolean; critical: boolean }[] {
  const statusById = new Map(data.steps.map((step) => [step.id, step.status]));
  return data.steps.flatMap((step) =>
    step.prerequisites.map((from) => ({
      from,
      to: step.id,
      waived: statusById.get(from) === 'cancelled',
      critical: analysis.criticalEdges.has(`${from}->${step.id}`),
    })),
  );
}
