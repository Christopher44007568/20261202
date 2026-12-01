import type {
  DependencyEdge,
  DependencyKind,
  DependencyNode,
  DependencyProject,
} from './types';

function buildSampleProject(): DependencyProject {
  const nodes = new Map<string, DependencyNode>();
  const edges: DependencyEdge[] = [];
  const key = (name: string, version: string) => `${name}@${version}`;

  function addNode(
    name: string,
    version: string,
    kind: DependencyKind = 'runtime',
    description?: string,
  ): string {
    const nodeKey = key(name, version);
    const existing = nodes.get(nodeKey);
    if (existing) return existing.id;
    const id = `sample_${nodes.size + 1}`;
    nodes.set(nodeKey, { id, name, version, kind, description, x: 0, y: 0 });
    return id;
  }

  function addEdge(
    from: string,
    to: string,
    constraint: string,
    kind: DependencyEdge['kind'] = 'runtime',
  ): void {
    if (edges.some((edge) => edge.from === from && edge.to === to && edge.kind === kind)) return;
    edges.push({
      id: `sample_edge_${edges.length + 1}`,
      from,
      to,
      constraint,
      kind,
    });
  }

  const root = addNode(
    '@atlas/storefront',
    '2.8.0',
    'root',
    '多区域零售前端，依赖图谱用于发布前审计。',
  );

  const react = addNode('react', '18.2.0');
  const reactNext = addNode('react', '18.3.1');
  const reactDom = addNode('react-dom', '18.2.0');
  const scheduler = addNode('scheduler', '0.23.2');
  const query = addNode('@tanstack/react-query', '5.51.1');
  const queryCore = addNode('@tanstack/query-core', '5.51.1');
  const design = addNode('@acme/design-system', '4.2.0');
  const designLegacy = addNode('@acme/design-system', '3.9.2');
  const radixDialog = addNode('@radix-ui/react-dialog', '1.1.1');
  const radixPortal = addNode('@radix-ui/react-portal', '1.1.1');
  const radixFocus = addNode('@radix-ui/react-focus-scope', '1.1.0');
  const analytics = addNode('@acme/analytics', '2.7.1');
  const telemetry = addNode('@acme/telemetry', '1.8.0');
  const zod = addNode('zod', '3.23.8');
  const zodLegacy = addNode('zod', '3.22.4');
  const dateFns = addNode('date-fns', '3.6.0');
  const clsx = addNode('clsx', '2.1.1');

  const vite = addNode('vite', '5.3.5', 'dev');
  const typescript = addNode('typescript', '5.5.4', 'dev');
  const vitest = addNode('vitest', '2.0.5', 'dev');
  const vitestRunner = addNode('@vitest/runner', '2.0.5', 'dev');
  const vitestUtils = addNode('@vitest/utils', '2.0.5', 'dev');
  const prettyFormat = addNode('@vitest/pretty-format', '2.0.5', 'dev');
  const pathe = addNode('pathe', '1.1.2', 'dev');
  const loupe = addNode('loupe', '3.1.1', 'dev');
  const esbuild = addNode('esbuild', '0.21.5', 'dev');
  const esbuildLinux = addNode('@esbuild/linux-x64', '0.21.5', 'optional');
  const rollup = addNode('rollup', '4.18.1', 'dev');
  const rollupLinux = addNode(
    '@rollup/rollup-linux-x64-gnu',
    '4.18.1',
    'optional',
  );
  const postcss = addNode('postcss', '8.4.40', 'dev');

  addEdge(root, react, '^18.2.0');
  addEdge(root, reactDom, '^18.2.0');
  addEdge(root, query, '^5.51.0');
  addEdge(root, design, '^4.2.0');
  addEdge(root, analytics, '^2.7.0');
  addEdge(root, zod, '^3.23.0');
  addEdge(root, dateFns, '^3.6.0');
  addEdge(root, vite, '^5.3.0', 'dev');
  addEdge(root, typescript, '^5.5.0', 'dev');
  addEdge(root, vitest, '^2.0.0', 'dev');

  addEdge(reactDom, react, '^18.2.0');
  addEdge(reactDom, scheduler, '^0.23.0');
  addEdge(query, react, '^18.2.0');
  addEdge(query, queryCore, '5.51.1');

  addEdge(design, reactNext, '^18.3.0');
  addEdge(design, radixDialog, '^1.1.0');
  addEdge(design, clsx, '^2.1.0');
  addEdge(designLegacy, reactNext, '^18.2.0');
  addEdge(designLegacy, clsx, '^2.0.0');

  addEdge(analytics, telemetry, '^1.8.0');
  addEdge(analytics, designLegacy, '^3.9.0');
  addEdge(analytics, zod, '^3.22.0');
  addEdge(telemetry, analytics, '^2.7.0');
  addEdge(telemetry, zodLegacy, '^3.22.0');

  addEdge(radixDialog, radixPortal, '^1.1.0');
  addEdge(radixDialog, radixFocus, '^1.1.0');
  addEdge(radixDialog, react, '^18.0.0');

  addEdge(vite, esbuild, '^0.21.0', 'dev');
  addEdge(vite, rollup, '^4.18.0', 'dev');
  addEdge(vite, postcss, '^8.4.0', 'dev');
  addEdge(esbuild, esbuildLinux, '0.21.5', 'optional');
  addEdge(rollup, rollupLinux, '4.18.1', 'optional');
  addEdge(vitest, vite, '^5.3.0', 'peer');
  addEdge(vitest, vitestRunner, '2.0.5', 'dev');
  addEdge(vitestRunner, vitestUtils, '2.0.5', 'dev');
  addEdge(vitestRunner, pathe, '^1.1.0', 'dev');
  addEdge(vitestUtils, prettyFormat, '2.0.5', 'dev');
  addEdge(vitestUtils, loupe, '^3.1.0', 'dev');

  return {
    schemaVersion: 1,
    name: '@atlas/storefront',
    version: '2.8.0',
    source: '内置示例',
    importedAt: new Date().toISOString(),
    nodes: [...nodes.values()],
    edges,
    collapsed: [],
  };
}

export function createSampleProject(): DependencyProject {
  return buildSampleProject();
}

export function createStressProject(): DependencyProject {
  const nodes: DependencyNode[] = [];
  const edges: DependencyEdge[] = [];

  function add(name: string, version: string, kind: DependencyKind = 'runtime'): string {
    const id = `stress_${nodes.length + 1}`;
    nodes.push({ id, name, version, kind, x: 0, y: 0 });
    return id;
  }

  function connect(
    from: string,
    to: string,
    constraint: string,
    kind: DependencyEdge['kind'] = 'runtime',
  ): void {
    edges.push({
      id: `stress_edge_${edges.length + 1}`,
      from,
      to,
      constraint,
      kind,
    });
  }

  const root = add('@scale/quantum-console', '12.4.0', 'root');
  const cores: string[] = [];
  const sharedIds: string[] = [];

  for (let coreIndex = 0; coreIndex < 24; coreIndex += 1) {
    const coreId = add(
      `@scale/core-${String(coreIndex + 1).padStart(2, '0')}`,
      `${2 + (coreIndex % 3)}.${coreIndex % 9}.0`,
    );
    cores.push(coreId);
    connect(root, coreId, `^${2 + (coreIndex % 3)}.0.0`);
  }

  for (let packageIndex = 0; packageIndex < 50; packageIndex += 1) {
    const versions = ['1.6.2', '2.3.1'];
    for (let versionIndex = 0; versionIndex < versions.length; versionIndex += 1) {
      const id = add(
        `@scale/shared-${String(packageIndex + 1).padStart(2, '0')}`,
        versions[versionIndex],
      );
      sharedIds.push(id);
    }
  }

  cores.forEach((coreId, coreIndex) => {
    for (let offset = 0; offset < 12; offset += 1) {
      const sharedIndex = (coreIndex * 5 + offset) % sharedIds.length;
      connect(coreId, sharedIds[sharedIndex], offset % 2 === 0 ? '^1.6.0' : '^2.3.0');
    }
    for (let offset = 0; offset < 8; offset += 1) {
      const id = add(
        `@scale/feature-${String(coreIndex + 1).padStart(2, '0')}-${String(offset + 1).padStart(2, '0')}`,
        `1.${offset}.0`,
      );
      connect(coreId, id, `^1.${offset}.0`);
    }
  });

  sharedIds.forEach((sharedId, sharedIndex) => {
    for (let offset = 0; offset < 8; offset += 1) {
      const id = add(
        `@scale/util-${String(sharedIndex + 1).padStart(3, '0')}-${offset + 1}`,
        `${1 + (offset % 2)}.${offset}.0`,
      );
      connect(sharedId, id, `^${1 + (offset % 2)}.0.0`);
      if (sharedIndex < 10 && offset === 0) {
        connect(id, sharedId, '^2.0.0');
      }
    }
  });

  for (let index = 0; index < 32; index += 1) {
    const id = add(`@scale/worker-${String(index + 1).padStart(2, '0')}`, '3.1.0', 'dev');
    connect(root, id, '^3.1.0', 'dev');
    connect(id, sharedIds[index], '^2.0.0', 'dev');
  }

  return {
    schemaVersion: 1,
    name: '@scale/quantum-console',
    version: '12.4.0',
    source: '1,000+ 节点压力样例',
    importedAt: new Date().toISOString(),
    nodes,
    edges,
    collapsed: [],
  };
}
