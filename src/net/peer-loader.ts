import type { Peer } from 'peerjs';

let loading: Promise<typeof Peer> | null = null;

export function loadPeer(): Promise<typeof Peer> {
  return (loading ??= import('peerjs').then((m) => m.Peer).catch((e: unknown) => { loading = null; throw e; }));
}
