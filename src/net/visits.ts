export function reportVisit(event: 'join' | 'leave', room: string, host: boolean): void {
  const body = JSON.stringify({ event, room, host });
  try {
    if (event === 'leave' && navigator.sendBeacon?.('/api/visit', new Blob([body], { type: 'text/plain' }))) return;
    void fetch('/api/visit', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'text/plain' } }).catch(() => {});
  } catch {}
}
