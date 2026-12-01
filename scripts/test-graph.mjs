import { readFileSync } from 'node:fs'
import { buildArcs, adjacency, shortestPath, kShortestPaths, reachableFrom } from '../src/composables/graph.js'

const map = JSON.parse(readFileSync(new URL('../src/data/sampleMap.json', import.meta.url)))
let failures = 0
const check = (name, cond) => {
  console.log((cond ? 'PASS' : 'FAIL') + ' ' + name)
  if (!cond) failures++
}

// 1. baseline main path H1 -> H7
let adj = adjacency(buildArcs(map.routes, new Set()))
let main = shortestPath(adj, 'H1', 'H7')
check('baseline path exists', !!main)
console.log('  main:', main.nodes.join('->'), 'cost', main.cost)
check('start appears exactly once', main.nodes.filter(n => n === 'H1').length === 1)

// 2. alternatives computed together
const alts = kShortestPaths(adj, 'H1', 'H7', 3)
check('3 simple paths found', alts.length === 3)
check('all paths loop-free', alts.every(p => new Set(p.nodes).size === p.nodes.length))

// 3. bottleneck = min capacity arc on main path
const minCap = Math.min(...main.arcs.map(a => a.capacity))
console.log('  bottleneck capacity:', minCap)
check('bottleneck detected', minCap === 60)

// 4. close H6 (临展厅): main + alt must update, no route via H6
adj = adjacency(buildArcs(map.routes, new Set(['H6'])))
const before = main
main = shortestPath(adj, 'H1', 'H7')
check('path after closing H6 exists', !!main)
check('closed hall excluded', !main.nodes.includes('H6'))
check('main path actually rerouted', main.nodes.join() !== before.nodes.join())
console.log('  rerouted:', main.nodes.join('->'), 'cost', main.cost)
const alts2 = kShortestPaths(adj, 'H1', 'H7', 3)
check('alts updated after close', alts2.every(p => !p.nodes.includes('H6')))

// 5. close H6 + H7: exit unreachable -> breakpoints reported
adj = adjacency(buildArcs(map.routes, new Set(['H6', 'H7'])))
const reach = reachableFrom(adj, 'H1')
const open = map.halls.filter(h => !['H6', 'H7'].includes(h.id)).map(h => h.id)
const bps = open.filter(id => !reach.has(id))
check('no false breakpoints here', bps.length === 0)

// 6. isolate H3 by closing H2 and H6 -> H3/H4 become breakpoints
adj = adjacency(buildArcs(map.routes, new Set(['H2', 'H6'])))
const reach2 = reachableFrom(adj, 'H1')
const open2 = map.halls.filter(h => !['H2', 'H6'].includes(h.id)).map(h => h.id)
const bps2 = open2.filter(id => !reach2.has(id))
console.log('  breakpoints:', bps2.join(','))
check('H3 is a breakpoint', bps2.includes('H3'))

// 7. ring route H2->H3->H4->H2: round trip start==end stays single start
adj = adjacency(buildArcs(map.routes, new Set()))
const ring = kShortestPaths(adj, 'H2', 'H2', 1)
check('round trip collapses to single start node', ring.length === 1 && ring[0].nodes.join(',') === 'H2')

process.exit(failures ? 1 : 0)
