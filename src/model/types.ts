export type StepStatus = 'planned' | 'cancelled';

export interface Resource {
  id: string;
  name: string;
  shortName: string;
  unit: string;
  capacity: number;
  color: string;
}

export interface ResourceRequirement {
  resourceId: string;
  amount: number;
}

export interface PlanStep {
  id: string;
  name: string;
  code: string;
  description: string;
  duration: number;
  resources: ResourceRequirement[];
  prerequisites: string[];
  status: StepStatus;
}

export interface PlannerData {
  steps: PlanStep[];
  resources: Resource[];
}

export interface ScheduledStep {
  step: PlanStep;
  start: number;
  finish: number;
  readyAt: number;
  wait: number;
  stage: number;
  cancelled: boolean;
  overlookedPrerequisites: string[];
  conflictResourceIds: string[];
}

export interface ResourceConflict {
  resourceId: string;
  stepId: string;
  at: number;
  wait: number;
  demand: number;
  capacity: number;
  blockerIds: string[];
  severity: 'queue' | 'capacity';
}

export interface ParallelBatch {
  index: number;
  steps: ScheduledStep[];
  start: number;
  finish: number;
  activeCount: number;
  cancelledCount: number;
}

export interface PlanAnalysis {
  scheduled: ScheduledStep[];
  byId: Map<string, ScheduledStep>;
  batches: ParallelBatch[];
  conflicts: ResourceConflict[];
  criticalPath: string[];
  criticalEdges: Set<string>;
  projectDuration: number;
  invalidDependencies: string[];
  cyclicStepIds: string[];
  resourcePeaks: Map<string, number>;
}

export interface Edge {
  from: string;
  to: string;
  waived: boolean;
  critical: boolean;
}
