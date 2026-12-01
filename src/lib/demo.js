import { edgesFromReferences, normalizeEntry } from './model.js';

const rawEntries = [
  {
    id: 'kuhn1962',
    key: 'kuhn1962',
    type: 'book',
    title: 'The Structure of Scientific Revolutions',
    authors: ['Thomas S. Kuhn'],
    year: '1962',
    venue: 'University of Chicago Press',
    abstract: 'A landmark account of how scientific paradigms emerge, normalize research, and eventually give way to revolution.',
    doi: ''
  },
  {
    id: 'kuhn1962-copy',
    key: 'kuhn1962_copy',
    type: 'book',
    title: 'The Structure of Scientific Revolutions',
    authors: ['Thomas S. Kuhn'],
    year: '1962',
    venue: 'University of Chicago Press',
    doi: ''
  },
  {
    id: 'merton1968',
    key: 'merton1968',
    type: 'article',
    title: 'The Matthew Effect in Science',
    authors: ['Robert K. Merton'],
    year: '1968',
    venue: 'Science',
    doi: '10.1126/science.159.3810.56',
    references: ['kuhn1962']
  },
  {
    id: 'merton1968-dup',
    key: 'merton1968b',
    type: 'article',
    title: 'The Matthew Effect in Science',
    authors: ['Robert K. Merton'],
    year: '1968',
    venue: 'Science',
    doi: '10.1126/science.159.3810.56',
    references: ['kuhn1962-copy']
  },
  {
    id: 'garfield1979',
    key: 'garfield1979',
    type: 'book',
    title: 'Citation Indexing: Its Theory and Application in Science, Technology, and Humanities',
    authors: ['Eugene Garfield'],
    year: '1979',
    venue: 'Wiley',
    references: ['merton1968', 'kuhn1962']
  },
  {
    id: 'small1973',
    key: 'small1973',
    type: 'article',
    title: 'Co-citation in the Scientific Literature: A New Measure of the Relationship Between Two Documents',
    authors: ['Henry Small'],
    year: '1973',
    venue: 'Journal of the American Society for Information Science',
    doi: '10.1002/asi.4630240406',
    references: ['garfield1979', 'merton1968-dup']
  },
  {
    id: 'fortunato2018',
    key: 'fortunato2018',
    type: 'article',
    title: 'Science of Science',
    authors: ['Santo Fortunato', 'Carl T. Bergstrom', 'Katy Börner'],
    year: '2018',
    venue: 'Science',
    doi: '10.1126/science.aao0185',
    references: ['kuhn1962', 'merton1968', 'garfield1979', 'small1973']
  },
  {
    id: 'rosvall2008',
    key: 'rosvall2008',
    type: 'article',
    title: 'Maps of Random Walks on Complex Networks Reveal Community Structure',
    authors: ['Martin Rosvall', 'Carl T. Bergstrom'],
    year: '2008',
    venue: 'PNAS',
    doi: '10.1073/pnas.0706851105',
    references: ['fortunato2018', 'small1973']
  },
  {
    id: 'wuchty2007',
    key: 'wuchty2007',
    type: 'article',
    title: 'The Increasing Dominance of Teams in Production of Knowledge',
    authors: ['Stefan Wuchty', 'Benjamin F. Jones', 'Brian Uzzi'],
    year: '2007',
    venue: 'Science',
    doi: '10.1126/science.1136099',
    references: ['garfield1979']
  },
  {
    id: 'sinatra2016',
    key: 'sinatra2016',
    type: 'article',
    title: 'Quantifying the Evolution of Individual Scientific Impact',
    authors: ['Roberta Sinatra', 'Dashun Wang', 'Pierre Deville'],
    year: '2016',
    venue: 'Science',
    doi: '10.1126/science.aaf5239',
    references: ['fortunato2018', 'wuchty2007']
  },
  {
    id: 'merton1973',
    key: 'merton1973',
    type: 'book',
    title: 'The Sociology of Science: Theoretical and Empirical Investigations',
    authors: ['Robert K. Merton'],
    year: '1973',
    venue: 'University of Chicago Press',
    references: ['kuhn1962']
  },
  {
    id: 'price1963',
    key: 'price1963',
    type: 'book',
    title: 'Little Science, Big Science',
    authors: ['Derek J. de Solla Price'],
    year: '1963',
    venue: 'Columbia University Press'
  },
  {
    id: 'vinkler2010',
    key: 'vinkler2010',
    type: 'article',
    title: 'The Evaluation of Research by Scientometric Indicators',
    authors: ['Peter Vinkler'],
    year: '2010',
    venue: 'Journal of Informetrics',
    references: ['moed2005']
  },
  {
    id: 'moed2005',
    key: 'moed2005',
    type: 'book',
    title: 'Citation Analysis in Research Evaluation',
    authors: ['Henk F. Moed'],
    year: '2005',
    venue: 'Springer'
  }
];

export function createDemoLibrary() {
  const entries = rawEntries.map(normalizeEntry);
  const { edges, unresolved } = edgesFromReferences(entries);
  return {
    name: '科学计量学 · 研究图谱.bib',
    importedAt: new Date().toISOString(),
    sourceFormat: 'bibtex',
    entries,
    sourceEdges: edges,
    unresolved,
    demo: true
  };
}

export const demoImportHistory = {
  type: 'import',
  summary: '载入内置示例书目',
  detail: `${rawEntries.length} 条记录`,
  createdAt: new Date().toISOString()
};
