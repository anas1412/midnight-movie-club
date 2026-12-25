import { registerAc3Decoder } from '@mediabunny/ac3';
import { registerDtsDecoder } from '@mediabunny/dts';
import { ALL_FORMATS, BlobSource, BufferTarget, canEncodeAudio, CmafOutputFormat, Conversion, HlsOutputFormat, Input, Output, PathedTarget, VideoSample, type ConversionVideoOptions, type InputAudioTrack, type InputVideoTrack } from 'mediabunny';
import { listUpTo } from './list';
import { mkvCues, mkvTracks, type MkvTrack } from './mkv';
import { SOUND, type Plan } from './plan';
import { putPiece, Refusal, type FilmCard, type FilmTrack } from './store';
import { languageCode, nameTracks, type Cue } from './subs';

registerAc3Decoder();
registerDtsDecoder();

export interface Sound { n: number; code: string; name: string; channels: number; plays: boolean; chosen: boolean }
export interface Look {
  long: number; width: number; height: number;
  /** Every browser plays the picture as it is; this one can at least read it. */
  plays: boolean; reads: boolean;
  codec: string;
  sounds: Sound[];
  /** Subtitles inside the file, by their number in it. */
  inside: { n: number; code: string; name: string }[];
}
export interface Job {
  id: string; key: string; plan: Plan;
  /** Which sound, by its number, or 0 for none. */
  sound: number;
  title: string; long: number;
  /** Every set of subtitles, with its lines where they are already known: the others are read out of the file. */
  tracks: { code: string; name: string; n?: number; cues?: Cue[] }[];
  pick: string;
}
export type ToPack = { do: 'look'; file: File } | { do: 'send'; job: Job } | { do: 'stop' };
export type FromPack =
  | { say: 'look'; look: Look }
  /** `ready` seconds of it can be watched. */
  | { say: 'sent'; ready: number }
  | { say: 'done' }
  | { say: 'failed'; why: string };

const tell = (m: FromPack): void => postMessage(m);
/** Seconds in a piece, at most: a picture is only cut where it starts afresh. */
const PIECE = 8;
/** H.264 with more than eight bits to a colour, which hardly any browser plays. */
const DEEP = /^avc1\.(?:6e|7a|f4)/i;

let input: Input | null = null, file: File | null = null, inside: MkvTrack[] = [];
let picture: InputVideoTrack | null = null, sounds: InputAudioTrack[] = [];
const stop = new AbortController();

async function look(f: File): Promise<Look> {
  file = f;
  input = new Input({ formats: ALL_FORMATS, source: new BlobSource(f) });
  if (!(await input.canRead())) throw new Refusal('That file is not a video this browser can read');
  picture = await input.getPrimaryVideoTrack();
  if (!picture) throw new Refusal('There is no picture in that file');
  sounds = await input.getAudioTracks();
  inside = await mkvTracks(f).catch(() => []);
  const codec = (await picture.getCodec()) ?? '', full = (await picture.getCodecParameterString()) ?? '';
  return {
    long: await input.computeDuration(), width: await picture.getDisplayWidth(), height: await picture.getDisplayHeight(), codec,
    plays: codec === 'avc' && !DEEP.test(full), reads: await picture.canDecode(),
    sounds: await Promise.all(sounds.map(async (a, i) => ({ n: i + 1, code: languageCode(await a.getLanguageCode()), name: (await a.getName()) ?? '', channels: await a.getNumberOfChannels(), plays: await a.canDecode(), chosen: (await a.getDisposition()).default }))),
    inside: inside.map((t) => ({ n: t.n, code: languageCode(t.language), name: t.name })),
  };
}

/** Paints each picture over in ordinary colours: left as they are, those of an HDR film come out grey. */
function plainColours(width: number, height: number): NonNullable<ConversionVideoOptions['process']> {
  const canvas = new OffscreenCanvas(width, height), pen = canvas.getContext('2d', { alpha: false })!;
  return (sample) => {
    sample.draw(pen, 0, 0, width, height);
    return new VideoSample(canvas, { timestamp: sample.timestamp, duration: sample.duration });
  };
}

async function send(job: Job): Promise<void> {
  const { signal } = stop, put = (name: string, body: BodyInit): Promise<void> => putPiece(job.id, job.key, name, body, signal);
  // What the subtitle menu can offer grows as they are read.
  const named = nameTracks(job.tracks), here: FilmTrack[] = [];
  const card = (whole: boolean): Promise<void> => put('film.json', JSON.stringify({ title: job.title, long: job.long, tracks: here, pick: job.pick, whole } satisfies FilmCard));
  const keep = async (i: number, cues: Cue[]): Promise<void> => {
    if (!cues.length) return;
    await put(`subs-${i}.json`, JSON.stringify(cues));
    here.push({ code: named[i].code, name: named[i].name, file: `subs-${i}.json` });
  };
  for (const [i, t] of job.tracks.entries()) if (t.cues) await keep(i, t.cues);
  const wanted = inside.filter((t) => job.tracks.some((x) => x.n === t.n));
  await card(!wanted.length);
  const reading = !wanted.length ? Promise.resolve() : mkvCues(file!, wanted, () => signal.aborted).then(async (found) => {
    for (const [i, t] of job.tracks.entries()) if (t.n !== undefined) await keep(i, found.get(t.n) ?? []);
    await card(true);
  });
  reading.catch(() => { /* Told of below. */ });

  // Pieces go up one after another, each followed by the list that now has it.
  let line = Promise.resolve(), waiting = 0, list = '', sent = 0, broken: unknown = null;
  const up = (work: () => Promise<void>): void => {
    waiting++;
    line = line.then(async () => { if (!broken) await work(); }).catch((e: unknown) => { broken ??= e; }).finally(() => { waiting--; });
  };
  const drained = async (left: number): Promise<void> => { while (waiting > left && !broken) await line; if (broken) throw broken; };
  const format = new HlsOutputFormat({
    segmentFormat: new CmafOutputFormat(), targetDuration: PIECE, live: true,
    getPlaylistPath: () => 'list.m3u8', getInitPath: () => 'init.m4s', getSegmentPath: ({ n }) => `seg-${n}.m4s`,
    onPlaylist: (content) => { list = content; },
    onInit: (t) => up(() => put('init.m4s', (t as BufferTarget).buffer!)),
    onSegment: (t, { n }) => {
      const { buffer } = t as BufferTarget;
      up(async () => {
        const from = performance.now();
        await put(`seg-${n}.m4s`, buffer!);
        sent = n;
        const { text, seconds, last } = listUpTo(list, sent, false);
        await put('list.m3u8', text);
        tell({ say: 'sent', ready: seconds });
        // Well ahead of everyone, and faster than they watch: the line is shared with the voices.
        const took = (performance.now() - from) / 1000;
        if (seconds > 120 && took < last / 2) await new Promise((r) => setTimeout(r, Math.min(took, last / 2) * 600));
      });
    },
  });
  const output = new Output({ format, target: new PathedTarget('all.m3u8', () => new BufferTarget()) });
  const { plan } = job, chosen = sounds[job.sound - 1];
  const again = async (): Promise<ConversionVideoOptions> => {
    if (plan.copy) return { codec: 'avc' };
    const w = await picture!.getDisplayWidth(), h = await picture!.getDisplayHeight(), height = plan.height, width = 2 * Math.round((w * height) / h / 2);
    const o: ConversionVideoOptions = { codec: 'avc', bitrate: plan.rate, keyFrameInterval: 4, forceTranscode: true, width, height, fit: 'fill' };
    if (await picture!.hasHighDynamicRange()) Object.assign(o, { process: plainColours(width, height), processedWidth: width, processedHeight: height });
    return o;
  };
  const soundCodec = (await canEncodeAudio('aac')) ? 'aac' : 'opus', copies = chosen && ['aac', 'mp3'].includes((await chosen.getCodec()) ?? '');
  const video = await again();
  const conversion = await Conversion.init({
    input: input!, output, showWarnings: false, tags: {},
    video: (t) => (t === picture ? video : { discard: true }),
    audio: (t) => (t !== chosen ? { discard: true } : copies ? {} : { codec: soundCodec, numberOfChannels: 2, bitrate: SOUND }),
  });
  if (!conversion.utilizedTracks.includes(picture!)) throw new Refusal('This browser cannot convert that video. Share your screen instead');
  signal.addEventListener('abort', () => void conversion.cancel());
  // In small steps: nothing is made faster than it can be sent, or it would all pile up in memory.
  for (let until = PIECE * 2; conversion.state !== 'done'; until += PIECE) { await conversion.execute({ until }); await drained(2); }
  await drained(0);
  await put('list.m3u8', listUpTo(list, sent, true).text);
  await reading;
  tell({ say: 'done' });
}

onmessage = async ({ data }: MessageEvent<ToPack>): Promise<void> => {
  try {
    if (data.do === 'look') tell({ say: 'look', look: await look(data.file) });
    else if (data.do === 'send') await send(data.job);
    else stop.abort();
  } catch (e) {
    if (stop.signal.aborted) return;
    if (!(e instanceof Refusal)) console.error(e);
    tell({ say: 'failed', why: e instanceof Refusal ? e.message : data.do === 'look' ? 'That file is not a video this browser can read' : 'That video could not be converted. Share your screen instead' });
  }
};
