import { DRINKS } from './drinks';
import { KEY_OF, noteOf } from './piano';
import { SONGS } from './songs';

export interface Book { title: string; about: string; color: number; text: readonly string[] }

const keysOf = (names: string): string => names.split(' ').map((n) => (n === '/' ? '/' : `[${KEY_OF.get(noteOf(n))!}]`)).join(' ');

const NOTES: Record<string, readonly string[]> = {
  'Old Fashioned': ['The oldest of them all. Sugar and bitters first, then the whiskey, then a large piece of ice and a strip of orange. Stir until it is cold. Do not shake it. It will know.'],
  'French 75': ['Named after a field gun, for the way it lands. Shake the gin, lemon and sugar, strain, and fill the glass up with champagne.'],
  'Bee\u2019s Knees': ['Honey hides a great deal. In the dry years it was asked to hide the gin. Loosen the honey with a little warm water, then shake with the rest.'],
  'Mary Pickford': ['For the film star, and as pink as her publicity. Equal rum and pineapple, and a teaspoon of grenadine. One cherry, at the bottom, as a reward.'],
  Aviation: ['Violet makes it the colour of the sky a while after sunset. A little violet is plenty. More tastes of soap.'],
  'Gin Rickey': ['Half a lime, squeezed and dropped in. Gin, ice, soda. No sugar at all. A drink for hot rooms and long films.'],
  'Ginger Ale': ['For whoever is driving, flying, or keeping an eye on the Raccoon. Plenty of ice and a slice of lemon. Nobody can tell.'],
  'Glass of Milk': ['Pour. Serve. Say nothing.'],
};

export const BOOKS: readonly Book[] = [
  {
    title: 'The House Book', about: 'What there is to do here', color: 0x24402f,
    text: [
      '# Welcome',
      'The Midnight Movie Club opens when the first guest signs the book in the hall, and closes when the last one goes home. Upstairs is the picture house. Downstairs is for before the film, after it, and during the dull parts.',
      'Nobody here is in charge of the evening. Everything in this book is yours to use.',
      '# The bar',
      'Through the arch. Stand at the counter, choose a drink and it is mixed for you. Carry it anywhere in the house. [KeyR] takes a sip and [KeyX] puts the glass down. The small bar upstairs, by the window, pours the same.',
      'Two guests with a glass each should not stand about in silence. [Digit5] raises yours.',
      '# The piano',
      'Sit on the green stool and the piano takes over your keyboard. Its keys show which letter plays them, and the book on its stand explains the rest. Everyone in the house hears you, so choose your moment.',
      'If you cannot play, the piano can. Choose a song in the book on the stand and look modest.',
      '# The card table',
      'Under the green lamp by the front window. The game is Twenty-one, and the house deals. One can play. Two is better.',
      '# Your coins',
      'The house pays its guests for their company: a coin for every minute you stay while the door is open to everyone. Behind a private door it pays nothing.',
      'After three hours, which is 180 coins, the purse is shut until the next day. The house is generous. It is not a fool.',
      '# The mirror',
      'In the hall, by the front door. It changes who you are, and what you have on. Hats, coats, gloves and shoes are cut to fit whoever puts them on.',
      '# One rule',
      'Do not talk during the last ten minutes.',
    ],
  },
  {
    title: 'The Bar Book', about: 'Eight drinks and how they are made', color: 0x6e4726,
    text: [
      '# Before you begin',
      'Shake a drink with juice in it. Stir one without. Use more ice than seems reasonable.',
      ...DRINKS.flatMap((d) => [`# ${d.name}`, `${d.of}.`, ...(NOTES[d.name] ?? [])]),
    ],
  },
  {
    title: 'Who\u2019s Who', about: 'The ten members of the club', color: 0x222a40,
    text: [
      '# The Bear', 'The host. Owns the velvet jacket, the slippers and, some say, the house. Has never once been seen to answer the telephone.',
      '# The Fox', 'The detective. Wears the trench coat indoors. Notices everything and mentions about half of it.',
      '# The Owl', 'The critic. One eyeglass, two elbow patches and a view on every film, delivered during the film.',
      '# The Rabbit', 'The projectionist. Hears a reel slip from two floors down. Shelved every book you see here, and knows when one goes back in the wrong place.',
      '# The Cat', 'The chanteuse. Has sung in every city worth singing in. Drinks milk, and dares you to say something.',
      '# The Rat', 'The bookie. Will give you odds on the ending. Do not take them.',
      '# The Raccoon', 'The card sharp. Ivory dinner jacket, white gloves, and a carnation to look at while the other hand is busy.',
      '# The Crow', 'The undertaker. Better company than you would think. Always the last to leave.',
      '# The Dragon', 'The collector. Rubies, first editions, favours. The wings are real. The rest came from somewhere, and it is best not to ask where.',
      '# The Penguin', 'The officer. Has never said of which navy. Salutes the projector, sits through the credits, and will not hear a word against the cold.',
    ],
  },
  {
    title: 'Songs for the Piano', about: 'Which keys to press', color: 0x5e1a15,
    text: [
      '# How to read this',
      'Every letter here is a key on your own keyboard. Press them from left to right. A stroke ends a line of the song.',
      '# Ode to Joy', 'Beethoven, 1824. The easiest great tune there is.',
      keysOf('E4 E4 F4 G4 / G4 F4 E4 D4 / C4 C4 D4 E4 / E4 D4 D4'), keysOf('E4 E4 F4 G4 / G4 F4 E4 D4 / C4 C4 D4 E4 / D4 C4 C4'),
      '# Auld Lang Syne', 'For midnight on the last night of the year.',
      keysOf('C4 F4 F4 F4 A4 / G4 F4 G4 A4 / F4 F4 A4 C5 D5 /'), keysOf('D5 C5 A4 A4 F4 / G4 F4 G4 A4 / F4 D4 D4 C4 F4'),
      '# F\u00fcr Elise', 'Beethoven, 1810. Everyone knows the start. Nobody knows the rest.',
      keysOf('E5 D#5 E5 D#5 E5 B4 D5 C5 A4 /'), keysOf('C4 E4 A4 B4 / E4 G#4 B4 C5'),
      '# And by itself', `The piano knows ${SONGS.length} pieces by heart, from ${SONGS[0].name} to ${SONGS[SONGS.length - 1].name}. The book on its stand lists them all.`,
      '# Its voice', 'What you hear is the Salamander Grand Piano, a concert grand recorded note by note by Alexander Holm. It is used under the licence Creative Commons Attribution 3.0. The notes were shortened and tuned again for this house.',
    ],
  },
  {
    title: 'The Missing Reel', about: 'A mystery in six short chapters', color: 0x3a2519,
    text: [
      '# I. Ten to midnight',
      'The film stopped one reel short of the end. The Rabbit went up to the projector with a lamp, and came down again without the lamp.',
      '\u201cIt is gone,\u201d said the Rabbit. \u201cThe last reel. Somebody in this house has it.\u201d',
      'The Fox, who had been waiting all evening for somebody to say something like that, stood up.',
      '# II. Where they were',
      'Only four guests had left the room during the film. The Fox asked each of them where they had been.',
      'The Raccoon had been at the bar, and had a drink to show for it. The Rat had been on the telephone. The Cat had been at the piano. The Crow had been reading by the fire.',
      '\u201cAnd nobody,\u201d said the Fox, \u201cheard anything odd?\u201d',
      '# III. What was heard',
      'The Rabbit had. The Rabbit hears everything. \u201cThe clock,\u201d said the Rabbit. \u201cIt struck eleven. And the telephone bell, just after. That is all. It was the quietest I have ever known this house.\u201d',
      'The Fox wrote that down, and underlined one word.',
      '# IV. What was found',
      'In the bar the fire had burned down to nothing, and nobody had put a log on it for hours. There was one wet ring on the counter. The lid of the piano was open, with a glass of milk on it, still full.',
      'By the telephone lay a slip of paper with a horse\u2019s name on it.',
      '\u201cWell,\u201d said the Owl, \u201cit is the Raccoon. It is always the Raccoon.\u201d',
      '# V. Stop here',
      'You now know everything the Fox knew. One guest was not where they said they were. Close the book and think, or turn the page if you must.',
      '# VI. Who had it',
      '\u201cThe Crow might have read by a dead fire,\u201d said the Fox. \u201cCrows see well in the dark, and forget to put logs on. The Rat was taking a bet: there is the bell, and there is the horse. The Raccoon had a drink: there is the ring.\u201d',
      '\u201cBut the Rabbit heard a quiet house. A singer at a piano for half an hour, and not one note?\u201d',
      'The Cat looked at the ceiling. Then the Cat reached behind the sofa and brought out the reel.',
      '\u201cThe dog dies,\u201d said the Cat. \u201cI thought you would all be happier not knowing.\u201d',
      'They sat for a while. Then the Bear put the reel back in its tin, and they played cards until two.',
    ],
  },
  {
    title: 'Moving Pictures', about: 'A short history, for before the film', color: 0x5c4a30,
    text: [
      '# 1895', 'On the 28th of December the Lumi\u00e8re brothers showed ten short films to a paying audience in the basement of the Grand Caf\u00e9 in Paris. The whole programme lasted about twenty minutes.',
      '# 1902', 'Georges M\u00e9li\u00e8s, a stage magician, sent a rocket into the eye of the Moon. A Trip to the Moon is about a quarter of an hour long and has been borrowed from ever since.',
      '# 1922', 'Nosferatu was made without asking the Dracula estate, which sued and won. The court ordered every copy destroyed. It missed some.',
      '# 1924', 'In Sherlock Jr., Buster Keaton plays a projectionist who falls asleep at work and walks into the film. Projectionists have been warned.',
      '# 1927', 'The Jazz Singer had only a few minutes of talking in it. They were enough. Within a few years the silent film was over.',
      '# Tonight', 'You are upstairs, somebody has brought a film, and nobody can agree on where to sit. In all that time very little has changed.',
    ],
  },
];
