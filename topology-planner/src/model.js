import { runDiagnostics } from './diagnostics.js';

export const MODEL_CHANGED_EVENT = 'topology-changed';

export class TopologyModel extends EventTarget {
  constructor(data) {
    super();
    this._data = structuredClone(data);
    this._diagnostics = runDiagnostics(this._data);
  }

  get data() {
    return this._data;
  }

  get zones() {
    return this._data.zones ?? [];
  }

  get zonePolicies() {
    return this._data.zonePolicies ?? [];
  }

  get nodes() {
    return this._data.nodes ?? [];
  }

  get links() {
    return this._data.links ?? [];
  }

  get diagnostics() {
    return this._diagnostics;
  }

  getNode(nodeId) {
    return this.nodes.find((node) => node.id === nodeId) ?? null;
  }

  getZone(zoneId) {
    return this.zones.find((zone) => zone.id === zoneId) ?? null;
  }

  getNodeDiagnostics(nodeId) {
    return this._diagnostics.filter((diagnostic) => {
      if (diagnostic.nodeIds?.includes(nodeId)) return true;
      if (diagnostic.nodeId === nodeId) return true;
      const link = this.getLink(diagnostic.linkId);
      return Boolean(
        link?.endpoints.some((endpoint) => endpoint.node === nodeId)
      );
    });
  }

  getLink(linkId) {
    return this.links.find((link) => link.id === linkId) ?? null;
  }

  moveNodeToZone(nodeId, zoneId) {
    const node = this.getNode(nodeId);
    const zone = this.getZone(zoneId);
    if (!node || !zone || node.zone === zoneId) return false;

    node.zone = zoneId;
    this.recompute({ reason: 'zone-moved', nodeId, zoneId });
    return true;
  }

  moveNodePosition(nodeId, position) {
    const node = this.getNode(nodeId);
    if (!node) return false;
    node.position = { ...node.position, ...position };
    this.dispatchEvent(new CustomEvent('node-position-moved', {
      detail: { reason: 'position-moved', nodeId }
    }));
    return true;
  }

  replaceAll(data) {
    this._data = structuredClone(data);
    this.recompute({ reason: 'replaced' });
  }

  recompute(detail = { reason: 'recomputed' }) {
    this._diagnostics = runDiagnostics(this._data);
    this.dispatchEvent(new CustomEvent(MODEL_CHANGED_EVENT, { detail }));
  }

  exportSnapshot() {
    return {
      version: this._data.version ?? 1,
      title: this._data.title ?? '',
      exportedAt: new Date().toISOString(),
      zones: structuredClone(this.zones),
      zonePolicies: structuredClone(this.zonePolicies),
      nodes: structuredClone(this.nodes),
      links: structuredClone(this.links),
      diagnosticSummary: {
        total: this._diagnostics.length,
        byRule: this._diagnostics.reduce((summary, diagnostic) => {
          summary[diagnostic.rule] = (summary[diagnostic.rule] ?? 0) + 1;
          return summary;
        }, {})
      }
    };
  }
}
