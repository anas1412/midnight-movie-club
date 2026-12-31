import '@fontsource-variable/cabin/index.css';
import './elsewhere.css';
import { PAPERS } from './papers';

export function addressFor(here: string): { link: string; shown: string; invited: boolean } {
  const { origin, pathname, host, searchParams } = new URL(here), room = searchParams.get('room');
  const rest = pathname + (room ? `?room=${encodeURIComponent(room)}` : '');
  return { link: origin + rest, shown: (host + rest).replace(/^www\./, '').replace(/\/$/, ''), invited: Boolean(room) };
}

export function sendToComputer(curtain: HTMLElement): void {
  const { link, shown, invited } = addressFor(location.href);
  const card = curtain.querySelector('.load-card')!, make = (tag: string, cls: string, text = ''): HTMLElement => {
    const e = document.createElement(tag);
    e.className = cls; e.textContent = text;
    return e;
  };
  curtain.classList.add('elsewhere');
  curtain.style.setProperty('--p', '1');
  card.querySelector('.load-what')?.remove();

  const address = make('div', 'elsewhere-address', shown), said = make('p', 'elsewhere-said'), doing = make('div', 'elsewhere-doing');
  said.setAttribute('role', 'status');
  const button = (text: string, act: () => void): void => {
    const b = make('button', 'elsewhere-button', text) as HTMLButtonElement;
    b.type = 'button';
    b.addEventListener('click', act);
    doing.append(b);
  };
  if ('share' in navigator) button('Send me the link', () => { navigator.share({ title: 'Midnight Movie Club', url: link }).catch(() => {}); });
  button('Copy the link', () => {
    const failed = (): void => { said.textContent = 'Hold your finger on the address to copy it'; };
    if (!navigator.clipboard) { failed(); return; }
    navigator.clipboard.writeText(link).then(() => { said.textContent = 'Copied. See you at the computer'; }, failed);
  });

  const papers = make('nav', 'elsewhere-papers');
  for (const [page, text] of PAPERS) {
    const a = make('a', '', text) as HTMLAnchorElement;
    a.href = page;
    papers.append(a);
  }
  const words = make('div', 'elsewhere-text');
  words.append(
    make('h1', 'elsewhere-title', invited ? 'Your invitation opens on a computer' : 'The club is made for a computer'),
    make('p', 'elsewhere-why', 'You walk around it with a keyboard and a mouse, so it does not open on a phone or a tablet.'),
    address, doing, said, papers,
  );
  card.append(words);
}
