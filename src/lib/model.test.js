import { describe, expect, it } from 'vitest';
import {
  buildNetwork,
  findDuplicateGroups,
  mergeSelectedNodes,
  normalizeEntry,
  splitMergedNode
} from './model.js';
import { importBibliography } from './importers.js';
import { createDemoLibrary } from './demo.js';

function entries() {
  return [
    normalizeEntry({ id: 'a', key: 'a', title: 'Alpha Study', year: '2020' }),
    normalizeEntry({ id: 'b', key: 'b', title: 'Beta Study', year: '2021' }),
    normalizeEntry({ id: 'c', key: 'c', title: 'Gamma Study', year: '2022' })
  ];
}

function edges() {
  return [
    { id: 's1', fromEntryId: 'a', toEntryId: 'b' },
    { id: 's2', fromEntryId: 'a', toEntryId: 'c' },
    { id: 's3', fromEntryId: 'b', toEntryId: 'c' }
  ];
}

describe('citation network merging', () => {
  it('does not create a self-loop when cited records are merged', () => {
    const libraryEntries = entries();
    const merge = {
      id: 'm1',
      entryIds: ['a', 'b'],
      createdAt: '2026-01-01T00:00:00.000Z'
    };
    const network = buildNetwork(libraryEntries, edges(), [merge]);
    expect(network.edges).toHaveLength(1);
    expect(network.edges[0].from).toBe('merge:m1');
    expect(network.edges[0].to).toBe('entry:c');
    expect(network.edges.some((edge) => edge.from === edge.to)).toBe(false);
    expect(network.edges[0].count).toBe(2);
  });

  it('restores original source-level edges after splitting', () => {
    const libraryEntries = entries();
    const originalEdges = edges();
    const merge = {
      id: 'm1',
      entryIds: ['a', 'b'],
      createdAt: '2026-01-01T00:00:00.000Z'
    };
    const merged = buildNetwork(libraryEntries, originalEdges, [merge]);
    const split = buildNetwork(libraryEntries, originalEdges, splitMergedNode([merge], merged.nodeMap.get('merge:m1')));
    expect(split.nodeMap.has('entry:a')).toBe(true);
    expect(split.nodeMap.has('entry:b')).toBe(true);
    expect(split.edges).toHaveLength(3);
    expect(originalEdges).toEqual(edges());
    expect(
      split.edges.some((edge) => {
        const refs = edge.references.map((ref) => `${ref.fromEntryId}>${ref.toEntryId}`);
        return refs.includes('a>b');
      })
    ).toBe(true);
  });

  it('merges selected nodes without retaining superseded merge records', () => {
    const libraryEntries = entries();
    const network = buildNetwork(libraryEntries, edges(), []);
    const merges = mergeSelectedNodes([], network, ['entry:a', 'entry:b'], {
      now: '2026-01-01T00:00:00.000Z'
    });
    const next = buildNetwork(libraryEntries, edges(), merges);
    const mergedNode = next.nodes.find((node) => node.isMerged);
    expect(mergedNode.entryIds).toEqual(['a', 'b']);
    expect(next.edges.some((edge) => edge.from === edge.to)).toBe(false);
  });
});

describe('duplicate analysis and import', () => {
  it('finds DOI duplicates but not records already in the same group', () => {
    const records = [
      normalizeEntry({ id: 'one', title: 'A Paper', doi: '10.1/ABC', year: '2020' }),
      normalizeEntry({ id: 'two', title: 'A Paper', doi: 'https://doi.org/10.1/abc', year: '2020' })
    ];
    const groups = findDuplicateGroups(records, []);
    expect(groups).toHaveLength(1);
    expect(groups[0].reason).toContain('DOI');
    const merged = findDuplicateGroups(records, [
      { id: 'm', entryIds: ['one', 'two'], createdAt: '2026-01-01T00:00:00.000Z' }
    ]);
    expect(merged).toHaveLength(0);
  });

  it('parses BibTeX reference keys into source edges', () => {
    const result = importBibliography(
      'sample.bib',
      `@article{alpha,
        title = {Alpha},
        author = {Ada Lovelace},
        year = {2020},
        references = {beta, gamma}
      }
      @book{beta,
        title = {Beta},
        author = {Grace Hopper},
        year = {2021}
      }
      @book{gamma,
        title = {Gamma},
        author = {Alan Turing},
        year = {2022}
      }`
    );
    expect(result.ok).toBe(true);
    expect(result.library.entries).toHaveLength(3);
    expect(result.library.sourceEdges).toHaveLength(2);
    expect(result.library.sourceEdges.map((edge) => edge.toEntryId).sort()).toEqual(['beta', 'gamma']);
  });

  it('skips BibTeX string blocks and accepts explicit JSON edges', () => {
    const bib = importBibliography(
      'with-string.bib',
      `@string{journal = "Science"}
      @article{one, title={One}, year={2020}, references={two}}
      @article{two, title={Two}, year={2021}}
      @article{three, title={Three}, year={2022}}`
    );
    expect(bib.ok).toBe(true);
    expect(bib.library.entries).toHaveLength(3);
    expect(bib.library.sourceEdges).toHaveLength(1);

    const json = importBibliography(
      'edges.json',
      JSON.stringify({
        entries: [
          { id: 'a', title: 'Paper A', year: '2020' },
          { id: 'b', title: 'Paper B', year: '2021' }
        ],
        edges: [{ source: 'a', target: 'b' }]
      })
    );
    expect(json.ok).toBe(true);
    expect(json.library.sourceEdges).toHaveLength(1);
    expect(json.library.sourceEdges[0].toEntryId).toBe('b');
  });

  it('keeps the demo graph acyclic of self-references after duplicate merges', () => {
    const library = createDemoLibrary();
    const duplicates = findDuplicateGroups(library.entries, []);
    let merges = [];
    let network = buildNetwork(library.entries, library.sourceEdges, merges);
    for (const duplicate of duplicates) {
      merges = mergeSelectedNodes(merges, network, duplicate.entryIds.map((id) => `entry:${id}`), {
        origin: 'duplicate'
      });
      network = buildNetwork(library.entries, library.sourceEdges, merges);
    }
    expect(network.edges.some((edge) => edge.from === edge.to)).toBe(false);
    expect(network.metrics.mergedCount).toBe(2);
    expect(network.uncitedNodes.length).toBeGreaterThan(0);
  });
});
