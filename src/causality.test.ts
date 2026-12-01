import { describe, expect, it } from 'vitest';
import {
  clearEdgeReview,
  deleteEvidence,
  dependentCausalEdgeIds,
  switchEvidenceVersion,
  validateWorkspace,
} from './causality';
import { createSeedWorkspace } from './seed';
import { activeVersion } from './utils';

describe('causal validation', () => {
  it('detects temporal inversion, unsupported causation and asserted hypotheses', () => {
    const analysis = validateWorkspace(createSeedWorkspace());
    const codes = analysis.issues.map((issue) => issue.code);

    expect(codes).toContain('temporal-inversion');
    expect(codes).toContain('unsupported-chain');
    expect(codes).toContain('hypothesis-as-fact');
    expect(analysis.issues).toHaveLength(3);
    expect(analysis.completeness).toBe(80);
  });

  it('clears the hypothesis warning when the assertion returns to pending', () => {
    const workspace = createSeedWorkspace();
    const resetHypothesis = {
      ...workspace,
      nodes: workspace.nodes.map((node) =>
        node.id === 'hypothesis-encrypted'
          ? { ...node, state: 'pending' as const }
          : node,
      ),
    };
    const codes = validateWorkspace(resetHypothesis).issues.map(
      (issue) => issue.code,
    );

    expect(codes).not.toContain('hypothesis-as-fact');
    expect(codes).toContain('temporal-inversion');
  });

  it('marks every causal edge in the dependency component when evidence is deleted', () => {
    const workspace = createSeedWorkspace();
    const impacted = dependentCausalEdgeIds(workspace, 'ev-audit');
    const result = deleteEvidence(workspace, 'ev-audit');

    expect(impacted).toHaveLength(5);
    expect(result.affectedCount).toBe(5);
    expect(result.workspace.nodes.some((node) => node.id === 'ev-audit')).toBe(false);
    const flagged = result.workspace.edges.filter(
      (edge) => edge.reviewFlags.some((flag) => flag.reason === 'evidence-deleted'),
    );
    expect(flagged).toHaveLength(5);
    expect(
      validateWorkspace(result.workspace).pendingReviewCount,
    ).toBe(5);
  });

  it('refreshes timeline date and review state when an evidence version changes', () => {
    const workspace = createSeedWorkspace();
    const draftSwitch = switchEvidenceVersion(
      workspace,
      'ev-login',
      'ev-login-v2',
    );
    const switched = draftSwitch.nodes.find(
      (node) => node.id === 'ev-login',
    );

    expect(switched?.kind).toBe('evidence');
    if (switched?.kind === 'evidence') {
      expect(activeVersion(switched).capturedAt).toBe(
        '2026-11-28T01:43:00+08:00',
      );
    }
    expect(
      draftSwitch.edges.filter(
        (edge) =>
          edge.reviewFlags.some(
            (flag) =>
              flag.reason === 'evidence-version' &&
              flag.evidenceId === 'ev-login',
          ),
      ),
    ).toHaveLength(5);

    const verifiedSwitch = switchEvidenceVersion(
      draftSwitch,
      'ev-login',
      'ev-login-v3',
    );
    expect(
      verifiedSwitch.edges.filter(
        (edge) =>
          edge.reviewFlags.some(
            (flag) =>
              flag.reason === 'evidence-version' &&
              flag.evidenceId === 'ev-login',
          ),
      ),
    ).toHaveLength(0);
    expect(
      verifiedSwitch.edges.find((edge) => edge.id === 'edge-egress-file')
        ?.reviewFlags,
    ).toHaveLength(1);
  });

  it('recomputes a conclusion after manual review', () => {
    const workspace = createSeedWorkspace();
    const reviewed = clearEdgeReview(workspace, 'edge-egress-file');
    const analysis = validateWorkspace(reviewed);

    expect(
      reviewed.edges.find((edge) => edge.id === 'edge-egress-file')
        ?.reviewFlags,
    ).toHaveLength(0);
    expect(analysis.edgeStates.get('edge-egress-file')).toBe('stable');
  });
});
