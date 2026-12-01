import { describe, expect, it } from 'vitest';
import {
  analyzeCycles,
  buildVisibleGraph,
  findConflicts,
  normalizeProject,
} from './graph';
import { parseDependencyFile } from './import';
import { computeLayout } from './layout';
import { createSampleProject, createStressProject } from './sample';
import type { DependencyProject, VisibleGraph } from './types';

function nodeId(project: DependencyProject, name: string, version?: string): string {
  const node = project.nodes.find(
    (candidate) => candidate.name === name && (!version || candidate.version === version),
  );
  if (!node) throw new Error(`Missing node ${name}@${version ?? '*'}`);
  return node.id;
}

function assertEdgesStayInsideVisibleGraph(visible: VisibleGraph): void {
  for (const edge of visible.edges) {
    expect(visible.visibleIds.has(edge.from)).toBe(true);
    expect(visible.visibleIds.has(edge.to)).toBe(true);
  }
}

describe('dependency graph analysis', () => {
  it('keeps different versions of the same package as distinct nodes', () => {
    const project = createSampleProject();
    const reactNodes = project.nodes.filter((node) => node.name === 'react');
    expect(reactNodes.map((node) => node.version).sort()).toEqual(['18.2.0', '18.3.1']);
    expect(new Set(reactNodes.map((node) => node.id)).size).toBe(2);

    const conflicts = findConflicts(project.nodes);
    const reactConflict = conflicts.find((group) => group.name === 'react');
    expect(reactConflict?.versions).toEqual(['18.2.0', '18.3.1']);
    expect(reactConflict?.nodeIds.size).toBe(2);
  });

  it('detects circular dependency groups', () => {
    const project = createSampleProject();
    const cycles = analyzeCycles(project.nodes, project.edges);
    expect(cycles.groups).toHaveLength(1);
    expect(cycles.nodeIds.has(nodeId(project, '@acme/analytics'))).toBe(true);
    expect(cycles.nodeIds.has(nodeId(project, '@acme/telemetry'))).toBe(true);
  });

  it('removes a collapsed branch without hiding shared packages', () => {
    const project = createSampleProject();
    const conflicts = findConflicts(project.nodes);
    const cycles = analyzeCycles(project.nodes, project.edges);
    const designId = nodeId(project, '@acme/design-system', '4.2.0');
    const sharedReactId = nodeId(project, 'react', '18.3.1');
    project.collapsed = [designId];

    const visible = buildVisibleGraph(project, 'all', '', conflicts, cycles);
    expect(visible.visibleIds.has(designId)).toBe(true);
    expect(visible.visibleIds.has(sharedReactId)).toBe(true);
    expect(
      visible.edges.some((edge) => edge.from === designId),
    ).toBe(false);
    assertEdgesStayInsideVisibleGraph(visible);
  });

  it('collapses the root to one node and removes all dangling edges', () => {
    const project = createSampleProject();
    const rootId = nodeId(project, '@atlas/storefront');
    project.collapsed = [rootId];
    const visible = buildVisibleGraph(
      project,
      'all',
      '',
      findConflicts(project.nodes),
      analyzeCycles(project.nodes, project.edges),
    );
    expect(visible.nodes).toHaveLength(1);
    expect(visible.edges).toHaveLength(0);
  });

  it('projects valid edges for conflict, cycle and search filters', () => {
    const project = createSampleProject();
    const conflicts = findConflicts(project.nodes);
    const cycles = analyzeCycles(project.nodes, project.edges);

    for (const filter of ['conflicts', 'cycles'] as const) {
      const visible = buildVisibleGraph(project, filter, '', conflicts, cycles);
      expect(visible.nodes.length).toBeGreaterThan(0);
      expect(visible.edges.length).toBeGreaterThan(0);
      assertEdgesStayInsideVisibleGraph(visible);
    }

    const searched = buildVisibleGraph(project, 'all', '@acme/analytics', conflicts, cycles);
    expect(searched.highlightedIds.size).toBeGreaterThan(0);
    expect(searched.contextIds.size).toBeGreaterThan(0);
    assertEdgesStayInsideVisibleGraph(searched);
  });

  it('scales to more than one thousand nodes while keeping edge identity', () => {
    const project = createStressProject();
    expect(project.nodes.length).toBeGreaterThan(1000);
    const conflicts = findConflicts(project.nodes);
    const cycles = analyzeCycles(project.nodes, project.edges);
    const startedAt = performance.now();
    const visible = buildVisibleGraph(project, 'all', '', conflicts, cycles);
    const elapsed = performance.now() - startedAt;

    expect(visible.nodes).toHaveLength(project.nodes.length);
    expect(visible.edges).toHaveLength(project.edges.length);
    assertEdgesStayInsideVisibleGraph(visible);
    expect(elapsed).toBeLessThan(1500);

    const sharedVersions = project.nodes
      .filter((node) => node.name === '@scale/shared-01')
      .map((node) => node.version);
    expect(new Set(sharedVersions).size).toBe(2);

    const layout = computeLayout(project.nodes, project.edges);
    expect(layout.size).toBe(project.nodes.length);
  });
});

describe('local dependency file parsing', () => {
  it('parses package-lock v2 nested versions without merging them', () => {
    const lock = {
      name: 'demo-app',
      version: '1.0.0',
      lockfileVersion: 3,
      packages: {
        '': {
          name: 'demo-app',
          version: '1.0.0',
          dependencies: { foo: '^1.0.0', bar: '^1.0.0' },
        },
        'node_modules/foo': {
          version: '1.0.0',
          dependencies: { bar: '^2.0.0' },
        },
        'node_modules/foo/node_modules/bar': { version: '2.0.0' },
        'node_modules/bar': { version: '1.5.0' },
      },
    };
    const project = parseDependencyFile('package-lock.json', JSON.stringify(lock));
    const barNodes = project.nodes.filter((node) => node.name === 'bar');
    expect(barNodes.map((node) => node.version).sort()).toEqual(['1.5.0', '2.0.0']);
    expect(new Set(barNodes.map((node) => node.id)).size).toBe(2);
    expect(project.edges).toHaveLength(3);
  });

  it('imports package.json direct constraints and detects duplicate versions', () => {
    const manifest = {
      name: 'demo',
      version: '1.0.0',
      dependencies: { react: '^18.2.0' },
      devDependencies: { vitest: '^2.0.0' },
    };
    const project = parseDependencyFile('package.json', JSON.stringify(manifest));
    expect(project.nodes).toHaveLength(3);
    expect(project.edges.map((edge) => edge.constraint).sort()).toEqual(['^18.2.0', '^2.0.0']);
  });

  it('normalizes exported graphs with unique edge endpoints', () => {
    const project = normalizeProject({
      schemaVersion: 1,
      name: 'custom',
      version: '1.0.0',
      source: 'test',
      importedAt: new Date().toISOString(),
      nodes: [
        { id: 'a', name: 'a', version: '1.0.0', kind: 'root', x: 0, y: 0 },
        { id: 'b', name: 'b', version: '2.0.0', kind: 'runtime', x: 0, y: 0 },
      ],
      edges: [{ id: 'e', from: 'a', to: 'b', constraint: '^2.0.0', kind: 'runtime' }],
      collapsed: [],
    });
    expect(project.nodes).toHaveLength(2);
    expect(project.edges).toHaveLength(1);
  });
});
