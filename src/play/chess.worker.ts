import { follow, now } from './chess';
import { choose, LEVELS } from './chesshouse';

self.onmessage = ({ data }: MessageEvent<{ id: number; moves: number[]; level: number }>) => {
  const line = follow(data.moves);
  self.postMessage({ id: data.id, move: line && !line.finish ? choose(now(line), Math.min(data.level, LEVELS.length - 1), line.seen) : -1 });
};
