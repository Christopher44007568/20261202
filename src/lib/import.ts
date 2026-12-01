import type {
  DependencyEdge,
  DependencyKind,
  DependencyNode,
  DependencyProject,
  EdgeKind,
} from './types';
import { makeId } from './utils';
import { normalizeProject } from './graph';

type JsonRecord = Record<string, unknown>;

const DEPENDENCY_SECTIONS: Array<{
  key: string;
  kind: EdgeKind;
}> = [
  { key: 'dependencies', kind: 'runtime' },
  { key: 'devDependencies', kind: 'dev' },
  { key: 'peerDependencies', kind: 'peer' },
  { key: 'optionalDependencies', kind: 'optional' },
];

function asRecord(value: unknown): JsonRecord | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as JsonRecord)
    : null;
}

function stringValue(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function jsonObject(raw: string): JsonRecord {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('文件不是有效的 JSON，请检查内容或另存为 UTF-8。');
  }
  const record = asRecord(parsed);
  if (!record) throw new Error('文件顶层必须是一个 JSON 对象。');
  return record;
}

function derivePackageName(path: string): string {
  const marker = 'node_modules/';
  const index = path.lastIndexOf(marker);
  return index >= 0 ? path.slice(index + marker.length) : path;
}

function makeEdge(
  from: string,
  to: string,
  constraint: string,
  kind: EdgeKind,
): DependencyEdge {
  return {
    id: makeId('edge'),
    from,
    to,
    constraint: constraint || '*',
    kind,
  };
}

function parseLockfileV2(
  lock: JsonRecord,
  fileName: string,
): DependencyProject {
  const packageEntries = asRecord(lock.packages);
  if (!packageEntries) throw new Error('package-lock.json 中缺少 packages 字段。');

  const rootEntry = asRecord(packageEntries['']) ?? {};
  const projectName =
    stringValue(rootEntry.name) ||
    stringValue(lock.name) ||
    fileName.replace(/\.json$/i, '');
  const projectVersion = stringValue(rootEntry.version) || stringValue(lock.version) || '1.0.0';
  const rootId = makeId('node');
  const nodes: DependencyNode[] = [
    {
      id: rootId,
      name: projectName,
      version: projectVersion,
      kind: 'root',
      description: '由 package-lock.json 解析的根项目',
      x: 0,
      y: 0,
    },
  ];
  const pathToId = new Map<string, string>([['', rootId]]);
  const idToKind = new Map<string, DependencyKind>([[rootId, 'root']]);

  for (const [path, rawEntry] of Object.entries(packageEntries)) {
    if (!path) continue;
    const entry = asRecord(rawEntry);
    if (!entry) continue;
    const name = stringValue(entry.name) || derivePackageName(path);
    if (!name) continue;
    const kind: DependencyKind = entry.dev
      ? 'dev'
      : entry.optional
        ? 'optional'
        : entry.peer
          ? 'peer'
          : 'runtime';
    const id = makeId('node');
    pathToId.set(path, id);
    idToKind.set(id, kind);
    nodes.push({
      id,
      name,
      version: stringValue(entry.version) || '0.0.0',
      kind,
      description:
        path && path !== `node_modules/${name}` ? `安装路径：${path}` : undefined,
      x: 0,
      y: 0,
    });
  }

  function resolveDependency(parentPath: string, dependencyName: string): string | undefined {
    let base = parentPath;
    for (let depth = 0; depth < 64; depth += 1) {
      const candidate = base ? `${base}/node_modules/${dependencyName}` : `node_modules/${dependencyName}`;
      const found = pathToId.get(candidate);
      if (found) return found;
      if (!base) return undefined;
      const nestedIndex = base.lastIndexOf('/node_modules/');
      base = nestedIndex >= 0 ? base.slice(0, nestedIndex) : '';
    }
    return undefined;
  }

  const edges: DependencyEdge[] = [];
  for (const [path, rawEntry] of Object.entries(packageEntries)) {
    const entry = asRecord(rawEntry);
    if (!entry) continue;
    const from = pathToId.get(path);
    if (!from) continue;
    for (const section of DEPENDENCY_SECTIONS) {
      const dependencies = asRecord(entry[section.key]);
      if (!dependencies) continue;
      for (const [dependencyName, rawConstraint] of Object.entries(dependencies)) {
        const to = resolveDependency(path, dependencyName);
        if (!to || to === from) continue;
        const targetKind = idToKind.get(to);
        edges.push(
          makeEdge(
            from,
            to,
            stringValue(rawConstraint),
            section.key === 'dependencies' && targetKind === 'dev' ? 'dev' : section.kind,
          ),
        );
      }
    }
  }

  return {
    schemaVersion: 1,
    name: projectName,
    version: projectVersion,
    source: fileName,
    importedAt: new Date().toISOString(),
    nodes,
    edges,
    collapsed: [],
  };
}

function parseLockfileV1(lock: JsonRecord, fileName: string): DependencyProject {
  const projectName =
    stringValue(lock.name) || fileName.replace(/\.json$/i, '') || '依赖项目';
  const projectVersion = stringValue(lock.version) || '1.0.0';
  const rootId = makeId('node');
  const nodes: DependencyNode[] = [
    {
      id: rootId,
      name: projectName,
      version: projectVersion,
      kind: 'root',
      description: '由旧版 lockfile 解析的根项目',
      x: 0,
      y: 0,
    },
  ];
  const edges: DependencyEdge[] = [];

  function walk(
    dependencies: JsonRecord,
    parentId: string,
    pathPrefix: string,
    kind: DependencyKind,
  ): void {
    for (const [name, rawEntry] of Object.entries(dependencies)) {
      const entry = asRecord(rawEntry);
      if (!entry) continue;
      const path = `${pathPrefix}/${name}`;
      const id = makeId('node');
      nodes.push({
        id,
        name,
        version: stringValue(entry.version) || '0.0.0',
        kind: entry.dev ? 'dev' : entry.optional ? 'optional' : kind,
        description: pathPrefix ? `依赖路径：${path}` : undefined,
        x: 0,
        y: 0,
      });
      edges.push(
        makeEdge(
          parentId,
          id,
          stringValue(entry.version) || '*',
          entry.dev ? 'dev' : entry.optional ? 'optional' : 'runtime',
        ),
      );
      const nested = asRecord(entry.dependencies);
      if (nested) walk(nested, id, path, kind);
    }
  }

  const dependencies = asRecord(lock.dependencies);
  if (dependencies) walk(dependencies, rootId, '', 'runtime');

  return {
    schemaVersion: 1,
    name: projectName,
    version: projectVersion,
    source: fileName,
    importedAt: new Date().toISOString(),
    nodes,
    edges,
    collapsed: [],
  };
}

function parseManifest(manifest: JsonRecord, fileName: string): DependencyProject {
  const projectName =
    stringValue(manifest.name) || fileName.replace(/\.json$/i, '') || '依赖项目';
  const projectVersion = stringValue(manifest.version) || '1.0.0';
  const rootId = makeId('node');
  const nodes: DependencyNode[] = [
    {
      id: rootId,
      name: projectName,
      version: projectVersion,
      kind: 'root',
      description: '由依赖描述文件解析的根项目',
      x: 0,
      y: 0,
    },
  ];
  const edges: DependencyEdge[] = [];
  const nodeByName = new Map<string, DependencyNode>();

  for (const section of DEPENDENCY_SECTIONS) {
    const dependencies = asRecord(manifest[section.key]);
    if (!dependencies) continue;
    for (const [name, rawVersion] of Object.entries(dependencies)) {
      if (name === projectName) continue;
      const version = stringValue(rawVersion) || '*';
      let node = nodeByName.get(name);
      if (!node) {
        node = {
          id: makeId('node'),
          name,
          version,
          kind: section.kind,
          description: '版本来自本地描述文件的声明范围',
          x: 0,
          y: 0,
        };
        nodeByName.set(name, node);
        nodes.push(node);
      }
      edges.push(makeEdge(rootId, node.id, version, section.kind));
    }
  }

  if (edges.length === 0) {
    const customDependencies = asRecord(manifest.packages) ?? asRecord(manifest.dependencies);
    if (customDependencies) {
      for (const [name, rawEntry] of Object.entries(customDependencies)) {
        const entry = asRecord(rawEntry);
        if (!entry) continue;
        const node: DependencyNode = {
          id: makeId('node'),
          name,
          version: stringValue(entry.version) || '*',
          kind: 'runtime',
          x: 0,
          y: 0,
        };
        nodes.push(node);
        edges.push(makeEdge(rootId, node.id, node.version, 'runtime'));
      }
    }
  }

  return {
    schemaVersion: 1,
    name: projectName,
    version: projectVersion,
    source: fileName,
    importedAt: new Date().toISOString(),
    nodes,
    edges,
    collapsed: [],
  };
}

function parseGenericGraph(graph: JsonRecord, fileName: string): DependencyProject | null {
  if (!Array.isArray(graph.nodes)) return null;
  const rawNodes = graph.nodes.flatMap((raw): DependencyNode[] => {
      const node = asRecord(raw);
      if (!node) return [];
      return [
        {
          id: stringValue(node.id) || makeId('node'),
          name: stringValue(node.name) || stringValue(node.package) || '未命名包',
          version: stringValue(node.version) || '0.0.0',
          kind: (stringValue(node.kind) || 'runtime') as DependencyKind,
          description: stringValue(node.description) || undefined,
          x: Number(node.x) || 0,
          y: Number(node.y) || 0,
        },
      ];
    });

  const rawEdges = Array.isArray(graph.edges) ? graph.edges : [];
  const edges = rawEdges
    .map((raw) => {
      const edge = asRecord(raw);
      if (!edge) return null;
      return {
        id: stringValue(edge.id) || makeId('edge'),
        from: stringValue(edge.from) || stringValue(edge.source),
        to: stringValue(edge.to) || stringValue(edge.target),
        constraint: stringValue(edge.constraint) || stringValue(edge.range) || '*',
        kind: (stringValue(edge.kind) || 'runtime') as EdgeKind,
      };
    })
    .filter((edge): edge is DependencyEdge => Boolean(edge?.from && edge?.to));

  return normalizeProject({
    schemaVersion: 1,
    name: stringValue(graph.name) || fileName.replace(/\.json$/i, ''),
    version: stringValue(graph.version) || '1.0.0',
    source: fileName,
    importedAt: new Date().toISOString(),
    nodes: rawNodes,
    edges,
    collapsed: Array.isArray(graph.collapsed)
      ? graph.collapsed.filter((id): id is string => typeof id === 'string')
      : [],
  });
}

export function parseDependencyFile(fileName: string, raw: string): DependencyProject {
  const graph = jsonObject(raw);

  if (Array.isArray(graph.nodes)) {
    const project = parseGenericGraph(graph, fileName);
    if (project && project.nodes.length > 0) return project;
    throw new Error('图谱文件没有可用的包节点。');
  }

  const packages = asRecord(graph.packages);
  if (packages) {
    return normalizeProject(parseLockfileV2(graph, fileName));
  }

  if (asRecord(graph.dependencies) && graph.lockfileVersion) {
    return normalizeProject(parseLockfileV1(graph, fileName));
  }

  if (
    ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'].some(
      (key) => asRecord(graph[key]),
    ) ||
    graph.name ||
    graph.version
  ) {
    const project = parseManifest(graph, fileName);
    if (project.nodes.length <= 1) {
      throw new Error('描述文件中没有找到 dependencies、devDependencies 等依赖声明。');
    }
    return normalizeProject(project);
  }

  throw new Error(
    '无法识别文件格式。支持 package.json、package-lock.json 或 DepMap 导出的 JSON。',
  );
}

export function exportProject(project: DependencyProject): string {
  return JSON.stringify(project, null, 2);
}
