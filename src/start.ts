import { handheld, thisDevice } from './core/handheld';

if (handheld(thisDevice())) void import('./ui/elsewhere').then(({ sendToComputer }) => sendToComputer(document.getElementById('loading')!));
else void import('./main');
