export interface Song { id: string; name: string; by: string; seconds: number }
export type Stroke = readonly [at: number, note: number, hard: number];

export const SONGS: readonly Song[] = [
  { id: 'fur-elise', name: 'F\u00fcr Elise', by: 'Beethoven, 1810', seconds: 131 },
  { id: 'clair-de-lune', name: 'Clair de Lune', by: 'Debussy, 1905', seconds: 304 },
  { id: 'gymnopedie', name: 'Gymnop\u00e9die No. 1', by: 'Satie, 1888', seconds: 126 },
  { id: 'entertainer', name: 'The Entertainer', by: 'Joplin, 1902', seconds: 243 },
  { id: 'prelude-in-c', name: 'Prelude in C', by: 'Bach, 1722', seconds: 128 },
  { id: 'turkish-march', name: 'Turkish March', by: 'Mozart, 1783', seconds: 123 },
  { id: 'raindrop', name: 'Raindrop Prelude', by: 'Chopin, 1839', seconds: 282 },
  { id: 'maple-leaf-rag', name: 'Maple Leaf Rag', by: 'Joplin, 1899', seconds: 185 },
  { id: 'traumerei', name: 'Tr\u00e4umerei', by: 'Schumann, 1838', seconds: 110 },
  { id: 'mountain-king', name: 'In the Hall of the Mountain King', by: 'Grieg, 1875', seconds: 140 },
  { id: 'minute-waltz', name: 'Minute Waltz', by: 'Chopin, 1847', seconds: 98 },
  { id: 'arabesque', name: 'First Arabesque', by: 'Debussy, 1891', seconds: 232 },
  { id: 'pathetique', name: 'Path\u00e9tique, slow movement', by: 'Beethoven, 1799', seconds: 245 },
  { id: 'prelude-in-e-minor', name: 'Prelude in E minor', by: 'Chopin, 1839', seconds: 124 },
  { id: 'minuet-in-g', name: 'Minuet in G', by: 'Petzold, 1725', seconds: 46 },
  { id: 'brahms-waltz', name: 'Waltz in A flat', by: 'Brahms, 1865', seconds: 72 },
  { id: 'fantaisie-impromptu', name: 'Fantaisie-Impromptu', by: 'Chopin, 1834', seconds: 276 },
  { id: 'moment-musical', name: 'Moment musical in F minor', by: 'Schubert, 1823', seconds: 115 },
  { id: 'wooden-soldiers', name: 'March of the Wooden Soldiers', by: 'Tchaikovsky, 1878', seconds: 43 },
  { id: 'sunflower', name: 'Sun Flower Slow Drag', by: 'Joplin, 1901', seconds: 243 },
  { id: 'ode-to-joy', name: 'Ode to Joy', by: 'Beethoven, 1824', seconds: 32 },
  { id: 'auld-lang-syne', name: 'Auld Lang Syne', by: 'Scottish', seconds: 38 },
];

const sheets = import.meta.glob<number[]>('./songs/*.json', { import: 'default' });

export function strokesOf(sheet: readonly number[]): Stroke[] {
  const out: Stroke[] = [];
  for (let i = 0, at = 0; i < sheet.length; i += 4) {
    at += sheet[i] / 1000;
    out.push([at, sheet[i + 1], sheet[i + 3] / 100], [at + sheet[i + 2] / 1000, sheet[i + 1], 0]);
  }
  return out.sort((a, b) => a[0] - b[0] || a[2] - b[2]);
}
export const fetchSong = async (song: Song): Promise<Stroke[]> => strokesOf(await sheets[`./songs/${song.id}.json`]());
export const clockOf = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
