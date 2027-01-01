import { Box3, Frustum, Matrix4, Mesh, MeshBasicMaterial, type Object3D, PerspectiveCamera, PlaneGeometry, PointLight, Quaternion, Scene, Texture, Vector3 } from 'three';
import { CAST } from './characters/cast';
import type { BuiltCharacter } from './characters/body';
import { Character } from './characters/character';
import type { StockName } from './characters/stock';
import { labelFor } from './core/keyboard-layout';
import { Counter } from './play/counter';
import { Ledger } from './play/ledger';
import { paidFor } from './play/ledger-pages';
import { WHOLE } from './characters/pieces';
import { Outfitter } from './play/outfitter';
import { offersFor, wornFrom } from './characters/catalogue';
import { allowed, dressed, lookOf, lookIn, RAILS, sameLook, tellLook, type Look } from './characters/wardrobe';
import { weavesIn } from './characters/clothes';
import { painted } from './render/textures/bake';
import { slowly } from './core/slowly';
import { Builder } from './core/builder';
import { Engine } from './core/engine';
import { toggleFullscreen } from './core/fullscreen';
import { Input } from './core/input';
import type { Action } from './core/bindings';
import { detectLayout, type Layout } from './core/keyboard-layout';
import { angleDelta, clamp, damp, lerp, smoothstep } from './core/math';
import { loadSettings, saveSettings } from './core/settings';
import { StateMachine } from './core/state';
import { FollowCamera } from './player/camera';
import { looksAt } from './player/seats';
import { Player, type Level } from './player/controller';
import { along, clearOfLeaf, followsGuest, gently, glide, intoEyes, leafTouches, opensAfter, paceTo, pathLength, wayIn, wayOut, type Point } from './player/doorway';
import { createMaterials } from './render/materials/library';
import { Post } from './render/post';
import { GpuTimer } from './render/gpu-timer';
import { LAYER } from './render/layers';
import { ViewThrough } from './render/view-through';
import { HALLWAY, mirrorInSight, OPENINGS, reflectedEye, roomOf, standsIn } from './world/openings';
import { Sightlines } from './render/sightlines';
import { quality } from './render/quality';
import { affordable, middle, sharpness } from './render/sharpness';
import { placeLights, setAmbience } from './render/ambience';
import { applyEnvironment, createRenderer, gpuName } from './render/renderer';
import { bakeRoom, dimmer, prepareAway, prepareRoom, useBakedLight, type BakeLight, type BakeLights, type LightRoom, type RoomName } from './render/lightmap';
import { castersIn } from './render/merge';
import { byShadow, bySurface, Chores, drawnOut, handfuls, Meanwhile, paced, putAway, reveal, Settled, Waits } from './render/behind';
import { paintDue, paintingTime, stillBlank } from './render/once';
import { weld } from './render/weld';
import type { Fittings } from './world/props/fittings';
import { SCREEN, showScreen } from './show/screen';
import { ScreenShare } from './show/share';
import { Cinema } from './show/cinema';
import { lookUp, readLink } from './show/clip';
import { ACCEPT, isSubtitles, Sending } from './film/sending';
import { Giving, readFiles } from './film/late';
import { Refusal, STORE, wantFilm } from './film/store';
import { HEIGHTS, type Subtitles } from './show/player';
import { Stage } from './show/stage';
import { CHANNELS } from './show/channels';
import { loudnessAt, Tube } from './show/tube';
import { Account, mayEnter } from './net/account';
import { Closet } from './net/closet';
import { warm } from './net/broker';
import { loadPeer } from './net/peer-loader';
import { AccountStrip } from './ui/account';
import { Chat } from './ui/chat';
import { Talkers } from './ui/talkers';
import { HouseSounds } from './world/sounds';
import { beatAt, DANCES, type DanceName } from './characters/dances';
import { hearHold, Pastimes, tellHold } from './play/pastimes';
import { Comings } from './net/comings';
import { Purse } from './net/purse';
import { countVisit, type Doing } from './net/visits';
import { EMOTES, saysOf, type Emote } from './characters/emotes';
import { Voice, type Mic } from './net/voice';
import { RoomBoard } from './net/board';
import { publicRooms } from './net/directory';
import { inviteLink, Session, STRANGER, TOO_MANY } from './net/session';
import { cleanName, newKey, validCode, type GuestState } from './net/protocol';
import { Plates } from './ui/plates';
import { Hud } from './ui/hud';
import { DANCE_CHOICES, EMOTE_CHOICES } from './ui/wheel';
import { takesFeedback } from './net/feedback';
import { FeedbackBox } from './ui/feedback';
import { ShareBox } from './ui/sharebox';
import { Strip } from './ui/strip';
import type { MenuActions, MenuStep } from './ui/menu';
import type { PropName } from './world/hall';
import '@fontsource-variable/cabin/index.css';
import './ui/hud.css';
import { buildExterior, STREET } from './world/exterior';
import { layFog } from './world/street/weather';
import { STREET_VIEW } from './world/street/window';
import { PARLOUR_VIEW } from './world/props/looking-glass';
import { photograph } from './render/photograph';
import { loadPhotos } from './render/photos';
import { raiseHall, GROUND_BOUNDS, HALL_BOUNDS, propAt, PROPS } from './world/hall';
import { DOOR, GROUND_FLOOR, HALL, LAYOUT, MIRROR, PORCH, UP, WELL } from './world/layout';
import { atCounter, KEEPER, NOOK_END, SHOP, SHOP_LAMP, shopInSight } from './world/shop';
import { ShopStock } from './world/shop-stock';
import { Staff } from './world/staff';
import { houseLights } from './world/lights';
import { frontDoor, loadPaintings, SWING } from './world/props/fixtures';
import { loadCarpets } from './world/props/carpets';
import { loadWallpaper } from './world/props/wallpaper';
import { LAMP_INTENSITY } from './world/props/lamp';
import type { MirrorProp } from './world/props/mirror';
import { raiseRoom, ROOM } from './world/room';
import { atStairs, closeStairs, crossing, headroomAt, storeys, tailLiftAt, treadAt } from './world/stairs';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const settings = loadSettings();
const account = new Account();
const strangerAtDoor = (): boolean => !account.known || !mayEnter(account.standing);
const params = new URLSearchParams(location.search);
const started = performance.now();
const curtain = document.getElementById('loading');
const progress = (done: number, what: string): void => {
  curtain?.style.setProperty('--p', String(done));
  const text = curtain?.querySelector('.load-what');
  if (text) text.textContent = what;
};
const loaded: Record<string, number> = { street: 0, house: 0, lastShaders: 0, shown: 0 };
const mark = (what: string): void => { loaded[what] = Math.round(performance.now() - started); };

const builder = new Builder();
const guestCount = Math.max(1, Math.min(CAST.length, Number(params.get('guests')) || CAST.length));
const CAST_NAMES = CAST.map((make) => make().name);
const looksAtFirst = CAST_NAMES.map((name): Look => allowed(lookOf(settings.looks[name]), settings.owned));
const first = Math.max(0, CAST_NAMES.slice(0, guestCount).indexOf(settings.guest));
const meshAtDoor = builder.guest(first, looksAtFirst[first], quality.bodyCell);
const AT_THE_STREET = ['brick', 'plaster', 'setts', 'flags', 'leaves', 'slates', 'grain', 'straw', 'pile'] as const;
const cloths = Object.fromEntries(([...AT_THE_STREET, 'planks', 'fairisle', 'distemper', 'hide', 'woven', 'worsted', 'herringbone', 'flannel', 'poplin', 'satin', 'quilted', 'knit', 'rib'] as const).map((name) => [name, () => builder.texture(name)]));
const paintingImages = loadPaintings(import.meta.env.BASE_URL);
const carpetImages = loadCarpets(import.meta.env.BASE_URL);
const wallpaperImage = loadWallpaper(import.meta.env.BASE_URL);
const baking = params.get('bakeLight') === '1';
const streetPhoto = baking ? Promise.resolve({ street: new Texture(), parlour: new Texture() }) : loadPhotos(import.meta.env.BASE_URL, { street: 'lightmaps/window.webp', parlour: 'lightmaps/parlour.webp' });

const renderer = createRenderer(canvas, params.get('gl') === '1');
await renderer.init();
const scene = new Scene();
const camera = new PerspectiveCamera(52, innerWidth / innerHeight, 0.08, 120);
camera.layers.enable(LAYER.OWN);
applyEnvironment(renderer, scene);



const papers: { wall?: Texture } = {};
const mats = createMaterials(papers), woven = mats.provide(cloths);
woven.start([...AT_THE_STREET, 'woven', ...weavesIn(dressed(first, looksAtFirst[first]))]);
const lights = houseLights(scene, quality.shadowSize);
const INNER = HALL.z1;
const HINGE_X = -DOOR.w / 2;
const door = frontDoor(mats);
door.object.position.set(0, 0, INNER);
door.object.rotation.y = Math.PI;
scene.add(door.object);
const outside = buildExterior(mats, lights.porch);
scene.add(outside.group);
layFog(scene);
const screen = showScreen(mats, renderer);
screen.object.position.set(0, UP, -ROOM.halfDepth);
scene.add(screen.object);
placeLights({ ...lights, spill: screen.spill });

const input = new Input(canvas);
const gpu = new GpuTimer(renderer);
const post = new Post(renderer, scene, camera, quality);

const menuActions: MenuActions = {
  host: () => {}, setPublic: () => {}, page: () => {}, find: () => {}, quit: () => {}, join: () => {}, turn: () => {}, confirm: () => {}, copyLink: () => {}, newCode: async () => {}, back: () => {}, feedback: () => {}, giveHost: () => {}, giveRemote: () => {}, remove: () => {}, letIn: () => {}, setAbout: () => {}, leaf: () => {},
};

let afford = Infinity;
const resize = (): void => {
  renderer.setPixelRatio(sharpness(innerWidth, innerHeight, devicePixelRatio, afford));
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
};
addEventListener('resize', resize);
resize();

const FRONT = STREET.front;
const HALF_FOV = Math.tan((52 * Math.PI) / 360);
interface Shot { from: Vector3; at: Vector3 }
const backFor = (w: number, h: number): number => Math.max(h / 2 / HALF_FOV, w / 2 / (HALF_FOV * camera.aspect));
const shotOfGuest = (out: Shot): Shot => {
  const back = backFor(3.3, 2.2);
  out.from.set(0.0, 1.3, FRONT + back + 0.3);
  out.at.set(0.05, 1.15, FRONT + 0.2);
  return out;
};
const shotOfPlate = (out: Shot): Shot => {
  const back = backFor(0.95, 0.95), aside = Math.min(1, camera.aspect / 1.7), { x, y } = STREET.plate;
  out.from.set(x + 0.42 * aside, y + 0.02, FRONT + back);
  out.at.set(x + 0.2 * aside, y - 0.03, FRONT);
  return out;
};
const ARRIVE: Shot = { from: new Vector3(0.8, 1.75, STREET.gate.z + 4.2), at: new Vector3(-0.1, 3.0, FRONT) };
const shot: Shot = { from: new Vector3(), at: new Vector3() }, wanted: Shot = { from: new Vector3(), at: new Vector3() };
let arrival = 0, shotReady = false;
const lookAt = new Vector3();
const streetCamera = (dt: number, time: number): void => {
  if (strangerAtDoor() || hud.arrival.renaming) shotOfPlate(wanted); else shotOfGuest(wanted);
  if (!shotReady) { shot.from.copy(wanted.from); shot.at.copy(wanted.at); shotReady = true; }
  const k = damp(2.2, dt);
  shot.from.lerp(wanted.from, k);
  shot.at.lerp(wanted.at, k);
  arrival = Math.min(1, arrival + dt / 6.5);
  const a = smoothstep(0, 1, arrival);
  camera.position.lerpVectors(ARRIVE.from, shot.from, a);
  lookAt.lerpVectors(ARRIVE.at, shot.at, a);
  camera.position.x += Math.sin(time * 0.21) * 0.05;
  camera.position.y += Math.sin(time * 0.17 + 1) * 0.025;
  camera.lookAt(lookAt);
};

let doorOpen = 0, doorWanted = false, doorHeld = false;
let indoors = 0, upstairs = 0;
const ease = (t: number): number => t * t * (3 - 2 * t);
const houseLight = (show: number): number => 1 - show * 0.84;
const LANTERN = 7, PORCH_LAMP = 3.2, MOON = 0.3;
lights.hall.intensity = LANTERN;
lights.porch.intensity = PORCH_LAMP;
lights.moon.intensity = MOON;
let shopSeen = false;
const lightTheNight = (dt: number, house: number): void => {
  if (!doorHeld) doorOpen = clamp(doorOpen + (doorWanted ? dt / 1.1 : -dt / 1.3), 0, 1);
  door.setOpen(ease(doorOpen));
  indoors = camera.position.y > UP && camera.position.z < INNER ? 1 : smoothstep(FRONT + 0.4, INNER - 0.3, camera.position.z);
  upstairs = smoothstep(UP + 0.3, UP + 1.4, camera.position.y);
  setAmbience({ house: Math.max(0, 0.3 + 0.7 * house), door: ease(doorOpen), shop: shopSeen ? 1 : 0 });
  outside.show(indoors < 0.999 || doorOpen > 0.001);
};

const chores = new Chores(), waits = new Waits();
const preparesAll = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend === true;
const meanwhile = preparesAll ? new Meanwhile((renderer as unknown as { _pipelines: ConstructorParameters<typeof Meanwhile>[0] })._pipelines) : null;
const rehearse = (): void => { if (meanwhile) meanwhile.during('everything', () => post.rehearse()); else post.rehearse(); };
let lateShadows = false;
const cardDone = (): Promise<void> | undefined => {
  const { device, gl } = renderer.backend as { device?: GPUDevice; gl?: WebGL2RenderingContext };
  return device?.queue.onSubmittedWorkDone() ?? (gl && drawnOut(gl));
};
const engine = new Engine((dt, time) => frame(dt, time));
renderer.info.autoReset = false;
const resetInfo = (): void => { renderer.info.reset(); requestAnimationFrame(resetInfo); };
requestAnimationFrame(resetInfo);

const prepareShaders = async (roots: Object3D[], mirror?: MirrorProp, some?: () => () => void): Promise<void> => {
  (renderer.info as { calls: number }).calls++;
  const drawing = (how: () => Promise<void> | undefined): Promise<void> | undefined => { const hide = reveal(roots), rest = some?.(), drawn = how(); rest?.(); hide(); return drawn; };
  await drawing(() => post.compileAsync(renderer));
  await drawing(() => mirror?.compileAsync(renderer, scene, camera));
};
const uploaded = new WeakSet<Texture>();
const texturesIn = (roots: Object3D[]): Texture[] => {
  const found: Texture[] = [];
  for (const root of roots) root.traverse((o) => {
    const m = (o as Mesh).material;
    if (!m) return;
    for (const material of Array.isArray(m) ? m : [m]) for (const value of Object.values(material)) {
      if ((value as Texture | null)?.isTexture && !uploaded.has(value as Texture)) { uploaded.add(value as Texture); found.push(value as Texture); }
    }
  });
  return found;
};

lightTheNight(0, 1);
streetCamera(0, 0);
const nextTurn = (): Promise<void> => new Promise((done) => { const { port1, port2 } = new MessageChannel(); port1.onmessage = () => { port1.close(); done(); }; port2.postMessage(0); });
const nextFrame = (): Promise<void> => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0)));
loaded.street = Math.round(performance.now() - started);
progress(0.12, 'Unlocking the house');

scene.updateMatrixWorld();
const lightUp = async (r: LightRoom): Promise<void> => {
  const baked = await useBakedLight(renderer, r, `${import.meta.env.BASE_URL}lightmaps/${r.name}.bin`, r.name === 'cinema' ? [lights.fill, screen.spill] : [lights.fill]);
  console.info('Baked light:', r.name, baked ? 'baked' : 'live (no bake for this layout)');
};
const outdoors = [prepareRoom('street', [outside.near]), prepareRoom('beyond', [outside.far])];
if (!baking) {
  await Promise.all(outdoors.map(lightUp));
  for (const { meshes } of outdoors) for (const { geometry } of meshes) if (!geometry.index) weld(geometry);
}
const dimStreet = (): void => outside.group.traverse((o) => { o.castShadow = false; });
if (!baking) dimStreet();
mark('lit');
const streetReady = prepareShaders([outside.group, door.object]);
progress(0.2, 'Waking your guest');
const hallComing = nextTurn().then(async () => {
  const [paintings, carpets, wallpaper, { parlour }] = await Promise.all([paintingImages, carpetImages, wallpaperImage, streetPhoto]);
  papers.wall = wallpaper;
  return slowly(raiseHall(mats, quality, lights.hall, paintings, carpets, parlour), nextTurn);
});
const roomComing = hallComing.then(async () => slowly(raiseRoom(mats, quality, lights, await paintingImages, await carpetImages, (await streetPhoto).street), nextTurn));
const greeter = new Character(dressed(first, looksAtFirst[first]), mats, quality, await meshAtDoor);
greeter.stepped = settings.stepped;
scene.add(greeter.group);
mark('guest');
progress(0.26, 'Furnishing the hall');

const idleMotion = { speed: 0, turn: 0, seated: false, seat: null, gazeYaw: 0, gazePitch: 0, talking: 0 };
const greet = (guest: Character, dt: number): void => {
  guest.group.visible = true;
  guest.place(PORCH.x, PORCH.z, Math.atan2(camera.position.x - PORCH.x, camera.position.z - PORCH.z));
  guest.update(dt, idleMotion);
};
const FADE = 1500;
let fading = false, open = false, lifted = false;
const liftCurtain = async (): Promise<void> => {
  loaded.shown = Math.round(performance.now() - started);
  console.info('Door (ms):', loaded.shown);
  const faded = new Promise<void>((done) => { curtain?.addEventListener('transitionend', (e) => { if (e.target === curtain) done(); }); setTimeout(done, FADE); });
  waits.longest = 0;
  fading = true;
  curtain?.classList.add('gone');
  await faded;
  curtain?.remove();
  await cardDone();
  fading = false;
  loaded.still = Math.round(waits.longest);
};
let callGuests = (): void => {};
const guestsCalled = new Promise<void>((call) => { callGuests = call; if (baking) call(); });
const openCurtain = async (): Promise<void> => {
  const eyes = new Settled();
  while (!eyes.ready) {
    await nextFrame();
    const from = performance.now();
    frame(1 / 60, engine.time);
    await meanwhile?.ready();
    await cardDone();
    eyes.saw(performance.now() - from);
  }
  progress(1, 'Doors open');
  await nextFrame();
  lifted = true;
  engine.start();
  await liftCurtain();
};
const behindTheCurtain = async (): Promise<void> => {
  while (!open) {
    if (!baking) paintDue(1 / 40, (t) => renderer.initTexture(t));
    if (chores.one()) await nextTurn(); else await new Promise((r) => setTimeout(r, 0));
  }
};
void behindTheCurtain();

const hall = await hallComing;
progress(0.36, 'Furnishing the hall');
hall.show(baking);
scene.add(hall.group);
mark('hall');
const room = await roomComing;
progress(0.44, 'Winding the clocks');
room.show(false);
scene.add(room.group);
await nextTurn();
scene.updateMatrixWorld();
mark('room');

const INDOORS = { hall: [hall.group], cinema: [room.group, screen.object] };
const indoorsLater = baking ? [] : (['hall', 'cinema'] as const).map((name) => prepareAway(name, INDOORS[name], (job) => builder.light(job)));
const meshed = CAST.slice(0, guestCount).map((_, i) => (i === first ? meshAtDoor : guestsCalled.then(() => builder.guest(i, looksAtFirst[i], quality.bodyCell))));
void woven.all();
const standIns = baking ? null : castersIn(room.group);
mark('unwrap');
if (baking) {
  const lightRooms = [prepareRoom('hall', INDOORS.hall), prepareRoom('cinema', INDOORS.cinema), ...outdoors];
  hall.fittings.attachBulbs();
  room.fittings.attachBulbs();
  const gas = outside.attachLamps();
  paintDue(Infinity, (t) => renderer.initTexture(t));
  scene.updateMatrixWorld();
  const shopLamp = new PointLight(SHOP_LAMP.color, 0, SHOP_LAMP.reach, 2);
  shopLamp.position.set(SHOP_LAMP.x, SHOP_LAMP.y, SHOP_LAMP.z);
  hall.group.add(shopLamp);
  const bulbs = (f: Fittings): BakeLight[] => f.bulbs.map((b) => ({ ...b, shadow: false }));
  const all = [lights.fill, ...lights.lamps, lights.porch, lights.moon, lights.hall, shopLamp, screen.spill, ...[...hall.fittings.bulbs, ...room.fittings.bulbs, ...gas].map((b) => b.light)];
  const sets: Record<RoomName, BakeLights> = {
    hall: { all, fixed: [{ light: lights.hall, intensity: LANTERN }, { light: shopLamp, intensity: SHOP_LAMP.power }, ...bulbs(hall.fittings)], dimmable: [] },
    street: { all, fixed: [{ light: lights.moon, intensity: MOON }, { light: lights.porch, intensity: PORCH_LAMP }, ...gas], dimmable: [] },
    beyond: { all, fixed: gas, dimmable: [] },
    cinema: { all, fixed: [], dimmable: [...lights.lamps.map((light) => ({ light, intensity: LAMP_INTENSITY })), ...bulbs(room.fittings)] },
  };
  for (const show of [hall.show, room.show, outside.show]) show(true);
  for (const r of lightRooms) {
    const outside = r.name === 'street' || r.name === 'beyond';
    hall.show(!outside); room.show(!outside); screen.object.visible = !outside;
    const file = await bakeRoom(renderer, scene, r, sets[r.name]);
    const res = await fetch(`/__bakeLight/${r.name}`, { method: 'POST', body: file });
    console.info('[bake]', r.name, `${r.atlas.width}x${r.atlas.height}`, `${Math.round(file.byteLength / 1024)} KB`, res.ok ? 'saved' : `not saved (${res.status})`);
  }
  for (const l of all) l.intensity = 0;
  const url = (name: RoomName): string => `${import.meta.env.BASE_URL}lightmaps/${name}.bin?${Date.now()}`;
  for (const r of lightRooms) if (r.name === 'street' || r.name === 'beyond') await useBakedLight(renderer, r, url(r.name), [lights.fill]);
  lights.fill.intensity = 1;
  const keep = async (name: string, photo: Blob): Promise<void> => {
    await fetch(`/__bakeLight/${name}`, { method: 'POST', body: photo });
    console.info('[bake]', name, `${Math.round(photo.size / 1024)} KB`);
  };
  await keep('window', await photograph(renderer, scene, STREET_VIEW));
  hall.show(true); screen.object.visible = true;
  for (const r of lightRooms) if (r.name === 'hall') await useBakedLight(renderer, r, url(r.name), [lights.fill]);
  await keep('parlour', await photograph(renderer, scene, PARLOUR_VIEW));
  console.info('[bake] done: reload without ?bakeLight=1 to play by it');
} else {
  hall.group.traverse((o) => { o.castShadow = false; });
}
hall.show(false);
mark('light');

const LEVELS = storeys(hall, room), { hall: hallLevel, room: roomLevel, stairs: stairsLevel } = LEVELS;
const view = new FollowCamera(camera, hall.boxes, GROUND_BOUNDS);
let level = hallLevel;
const goLevel = (to: Level): void => { level = to; player.setLevel(to); view.setLevel(to.view?.boxes ?? to.boxes, to.view?.bounds ?? to.bounds); };
const crossStairs = (to: { x: number; z: number }): void => {
  if (walk) return;
  const next = crossing(level, LEVELS, to);
  if (next !== level) goLevel(next);
};
const OUTSIDE = { x: 0, z: FRONT + 0.6, yaw: Math.PI };
const players: Player[] = [];
for (let i = 0; i < guestCount; i++) {
  await nextTurn();
  const guest = i === first ? greeter : Character.understudy(dressed(i, looksAtFirst[i]), mats, quality);
  guest.stepped = settings.stepped;
  guest.group.visible = guest === greeter;
  if (guest !== greeter) scene.add(guest.group);
  players.push(new Player(guest, input, view, room.boxes, ROOM, room.seats, OUTSIDE));
}
await nextTurn();
mark('guests');
for (const one of players) {
  one.others = players.filter((p) => p !== one);
  one.crossing = (_from, to) => { if (one === player) crossStairs(to); };
  one.tread = treadAt; one.headroom = headroomAt;
  one.tailOver = (x, z, yaw, floor) => tailLiftAt(x, z, yaw, floor, one.character.tailReach);
}
const sight = new Sightlines(players.length, camera);
scene.add(sight.group);
let player = players.find((p) => p.character.name === settings.guest) ?? players[0];
player.takeControl();
const guest = player.character;
const plates: Record<PropName, Plates> = {
  book: new Plates(hall.faces.book, 'book', camera, canvas, input.bindings, menuActions),
  phone: new Plates(hall.faces.phone, 'card', camera, canvas, input.bindings, menuActions),
  board: new Plates(hall.faces.board, 'board', camera, canvas, input.bindings, menuActions),
};
const houses = new RoomBoard((ask) => publicRooms(players.length, ask), () => { if (plates.board.listing) plates.board.show(RESTING.board); });
const RESTING: Record<PropName, MenuStep> = {
  book: { step: 'rest', title: 'Guest book', hint: 'Sign it to open a room' },
  phone: { step: 'rest', title: 'Telephone', hint: 'Ring a room by its code' },
  board: { step: 'rooms', board: houses, seats: players.length },
};
for (const name of Object.keys(plates) as PropName[]) plates[name].show(RESTING[name]);

const choose = (i: number): void => {
  player.active = false;
  player = players[i];
  player.setLevel(level);
  player.active = true;
  attend();
};
const attend = (): void => players.forEach((p, i) => p.setPresent(p === player || (taken.has(i) && i !== dressing?.from)));
const free = (from: number, by: number): number => {
  for (let n = 0, i = from; n < players.length; n++, i = (i + by + players.length) % players.length) if (!taken.has(i)) return i;
  return -1;
};

let dressing: { from: number; asked: boolean; row: number; spin: number; locked: boolean } | null = null;
const trying = new Map<number, Look>();
const mine = (i: number): Look => allowed(lookOf(settings.looks[CAST_NAMES[i]]), settings.owned);
const wears: Look[] = players.map((_, i) => mine(i));
let tailor: Builder | null = null, tailorLeaves = 0;
const making = new Set<number>();
const redress = async (i: number, look: Look): Promise<void> => {
  if (sameLook(wears[i], look)) return;
  wears[i] = look;
  if (making.has(i)) return;
  making.add(i);
  try {
    for (let done: Look | null = null; !done || !sameLook(done, wears[i]);) {
      done = wears[i];
      window.clearTimeout(tailorLeaves);
      const built = await (tailor ??= new Builder(2)).guest(i, done, quality.bodyCell, false);
      if (!sameLook(done, wears[i])) continue;
      const p = players[i], was = p.character, into = new Character(dressed(i, done), mats, quality, built);
      scene.add(into.group);
      p.change(into);
      heed(p);
      was.dispose();
    }
  } catch (e) { console.warn('Could not change clothes', e); } finally {
    making.delete(i);
    if (dressing) showDressing();
    window.clearTimeout(tailorLeaves);
    if (!making.size) tailorLeaves = window.setTimeout(() => { tailor?.close(); tailor = null; }, 30000);
  }
};
const wear = (i: number): void => {
  const was = player;
  if (players[i] === was) return;
  players[i].standAt(was.x, was.z, was.yaw);
  void redress(i, trying.get(i) ?? mine(i));
  choose(i);
};
const outfitter = new Outfitter({
  look: (row) => { if (dressing) { dressing.row = row; dressing.spin = 0; } },
  done: () => confirmDressing(),
  back: () => cancelDressing(),
  rustle: () => sounds.noise('page', player.character.group.position, 0.5),
  key: (what) => labelFor(input.bindings.primary(what === 'done' ? 'jump' : 'drop'), hud.currentLayout),
  guest: (i) => {
    if (!dressing || dressing.asked || (i !== dressing.from && taken.has(i))) return;
    dressing.row = 0;
    wear(i);
    showDressing();
  },
  wear: (rail, n) => {
    if (!dressing || dressing.asked) return;
    const i = players.indexOf(player), look = [...(trying.get(i) ?? mine(i))] as [number, number, number, number, number];
    look[rail] = n;
    dressing.row = rail + 1;
    trying.set(i, look);
    void redress(i, look);
    showDressing();
  },
});
scene.add(outfitter.group);
canvas.addEventListener('pointermove', (e) => { if (counter.open && !input.locked) canvas.style.cursor = ledger.point(e.clientX, e.clientY, camera) ? 'pointer' : ledger.over || !counter.on ? 'default' : 'grab'; else if (dressing && !input.locked) canvas.style.cursor = outfitter.point(e.clientX, e.clientY, camera) ? 'pointer' : outfitter.over ? 'default' : 'grab'; });
const showDressing = (note = ''): void => {
  const i = players.indexOf(player), look = trying.get(i) ?? mine(i);
  outfitter.show({
    guest: i, busy: dressing?.asked === true,
    guests: players.map((p, k) => ({ i: k, name: p.character.name, who: k !== dressing?.from && taken.has(k) ? `${nameOf(k)} is here` : '' })),
    rails: RAILS.map((_, k) => { const offers = offersFor(i, k, settings.owned); return { offers, worn: wornFrom(offers, look, k) }; }),
  }, note || (making.has(i) ? 'Changing' : 'Drag the guest to turn round'));
};
const stopDressing = (): void => {
  const locked = dressing?.locked;
  dressing = null; hud.setWardrobe(false); attend();
  canvas.style.cursor = '';
  if (locked) { mouseFree = false; input.lock(); }
  for (const i of trying.keys()) if (!taken.has(i) || players[i] === player) void redress(i, mine(i));
  trying.clear();
  window.clearTimeout(tailorLeaves);
  if (!making.size) tailorLeaves = window.setTimeout(() => { tailor?.close(); tailor = null; }, 30000);
  if (settings.guest !== player.character.name) { settings.guest = player.character.name; saveSettings(settings); void closet.goesAs(settings.guest); }
};
const stock = new ShopStock(mats, quality), ledger = new Ledger({
  picks: (id) => counter.pick(id),
  presses: (id) => counter.press(id),
  tries: () => counter.act('interact'),
  pays: () => counter.act('use'),
  leaves: () => counter.leave(),
  rustle: () => sounds.noise('page', player.character.group.position, 0.5),
  key: (what) => labelFor(input.bindings.primary(what === 'try' ? 'interact' : what === 'pay' ? 'use' : 'jump'), hud.currentLayout),
});
const staff = new Staff(mats, quality, (out) => pastimes.slideBook(out));
scene.add(stock.group, ledger.group, staff.group);
let shopSpin = 0;
const counter = new Counter({
  signedIn: () => purse.signedIn,
  owns: (ware) => paidFor(ware, settings.owned),
  fits: (ware) => { const i = players.indexOf(player); return lookIn(i, ware, mine(i)) !== null; },
  buys: (id) => purse.buys(id),
  tries: (piece) => {
    const i = players.indexOf(player);
    shopSpin = 0;
    if (piece) trying.set(i, lookIn(i, piece, mine(i))!); else trying.delete(i);
    void redress(i, trying.get(i) ?? mine(i));
  },
  keeps: (piece) => {
    const i = players.indexOf(player), look = lookIn(i, piece, mine(i))!;
    shopSpin = 0;
    trying.delete(i);
    void closet.keep(CAST_NAMES[i], look);
    void redress(i, look);
  },
  says: (line) => stock.says(line),
  sold: () => { stock.pays(); sounds.noise('chips', player.character.group.position, 0.6); },
});
const porchLamp = { at: lights.porch.position.clone(), color: lights.porch.color.clone(), reach: lights.porch.distance };
const shopLight = (on: boolean): void => {
  const { porch } = lights;
  if (on) porch.position.set(SHOP_LAMP.x, SHOP_LAMP.y, SHOP_LAMP.z); else porch.position.copy(porchLamp.at);
  if (on) porch.color.set(SHOP_LAMP.color); else porch.color.copy(porchLamp.color);
  porch.distance = on ? SHOP_LAMP.reach : porchLamp.reach;
  porch.intensity = on ? SHOP_LAMP.power : PORCH_LAMP;
};
const atShop = (): boolean => level === hallLevel && atCounter(player);
let shopLocked = false;
const shelve = (): void => {
  const { ware, on, busy, line } = counter, i = players.indexOf(player);
  if (ware.of) stock.show(ware.of);
  ledger.show({ picked: ware.id, on, busy, line, fits: lookIn(i, ware, mine(i)) !== null, coins: purse.coins, owned: settings.owned }, '');
};
const enterShop = (): void => {
  player.standAt(SHOP.stand.x, SHOP.stand.z, 0);
  view.yaw = Math.PI;
  shopLocked = input.locked;
  freeMouse();
  counter.enter();
  shelve();
  ledger.open();
  sounds.noise('bell', SHOP.top, 0.25);
};
const shopFrom = new Vector3(), shopAt = new Vector3(), shopEyes = new Vector3();
const shopShot = (dt: number): boolean => {
  if (!counter.open) return false;
  const { left, top } = Outfitter.frame(camera), half = Math.tan((camera.fov * Math.PI) / 360), tall = player.character.height;
  if (counter.on) {
    const [y, far] = ({ [WHOLE]: [tall * 0.55, 2.75], 0: [tall - 0.2, 1.75], 1: [tall * 0.52, 2.6], 2: [tall * 0.45, 2.1], 3: [0.32, 1.7], 4: [tall - 0.34, 1.6] } as Record<number, [number, number]>)[counter.ware.rail], back = Math.min(top < 1 ? far * 1.5 : far, player.z - GROUND_FLOOR.z0 - 1.2);
    shopAt.set(player.x - (1 - left) * half * camera.aspect * back, player.floor + y - (1 - top) * half * back, player.z);
    shopFrom.set(player.x, player.floor + Math.max(0.55, y + 0.12), player.z - back);
  } else {
    const back = top < 1 ? 2.6 : 1.9;
    shopFrom.set(SHOP.x - 0.05, 1.32, NOOK_END.z + KEEPER.z - back);
    shopAt.set(SHOP.x - 0.05 - (1 - left) * half * camera.aspect * back * 0.8, 1.1 - (1 - top) * half * back, NOOK_END.z + KEEPER.z);
  }
  const k = usingView < 0.02 ? 1 : damp(5, dt);
  propShot.from.lerp(shopFrom, k); propShot.at.lerp(shopAt, k);
  return true;
};
let inShop = false;
const shopTime = (dt: number, time: number): void => {
  const seen = shopInSight(camera.position);
  if (seen !== shopSeen) { shopSeen = seen; shopLight(seen); }
  stock.update(dt, seen, player.eyes(shopEyes));
  staff.update(dt, time, camera.position, players, !walk);
  if (!dressing) hud.setWardrobe(counter.open);
  if (counter.open) { shelve(); inShop = true; }
  else if (inShop) { inShop = false; canvas.style.cursor = ''; if (shopLocked && state.current === 'room') { mouseFree = false; input.lock(); } }
  ledger.hold(camera, dt, counter.open);
};
const atDoor = (): boolean => level === hallLevel && Math.abs(player.x) < DOOR.w * 0.8 && player.z > INNER - 0.95;
const atMirror = (): boolean => level === hallLevel && here.size === players.length && Math.hypot(player.x - MIRROR.stand.x, player.z - MIRROR.stand.z) < MIRROR.reach;
const mirrorFrom = new Vector3(), mirrorAt = new Vector3();
const dressingShot = (dt: number): boolean => {
  if (!dressing) return false;
  const tall = player.character.height, [y, far] = ([[tall * 0.52, 2.75], [tall - 0.3, 1.75], [tall * 0.52, 2.6], [tall * 0.45, 2.1], [0.32, 1.7], [tall - 0.34, 1.6]] as const)[dressing.row];
  const { left, top } = Outfitter.frame(camera), half = Math.tan((camera.fov * Math.PI) / 360), back = top < 1 ? far * 1.5 : far;
  mirrorAt.set(player.x, player.floor + y - (1 - top) * half * back, player.z - (1 - left) * half * camera.aspect * back);
  mirrorFrom.set(player.x + back, player.floor + Math.max(0.55, y + 0.12), player.z);
  const k = usingView < 0.02 ? 1 : damp(6, dt);
  propShot.from.lerp(mirrorFrom, k); propShot.at.lerp(mirrorAt, k);
  return true;
};
const startDressing = (): void => {
  const i = players.indexOf(player);
  dressing = { from: i, asked: false, row: 0, spin: 0, locked: input.locked };
  freeMouse();
  window.clearTimeout(tailorLeaves);
  void (tailor ??= new Builder(2)).guest(i, wears[i], quality.bodyCell, false).catch(() => {});
  hud.setWardrobe(true);
  showDressing();
  outfitter.open();
};
const nextGuest = (by: -1 | 1): void => {
  if (!dressing) return;
  const n = players.length, from = dressing.from;
  for (let k = 1, i = players.indexOf(player); k <= n; k++) {
    i = (i + by + n) % n;
    if (i === from || !taken.has(i)) { wear(i); break; }
  }
  showDressing();
};
const confirmDressing = (): void => {
  if (!dressing || dressing.asked) return;
  const to = players.indexOf(player), look = trying.get(to);
  if (look) void closet.keep(CAST_NAMES[to], look);
  if (to === dressing.from || !session.online) { stopDressing(); return; }
  dressing.asked = true;
  showDressing('One moment');
  session.change(to);
};
const cancelDressing = (): void => {
  if (!dressing) return;
  wear(dressing.from);
  stopDressing();
};

const WALK_PACE = 1.15, BACK_PACE = 0.8, TURN_PACE = 3.6;
type Way = 'in' | 'out';
interface Walk {
  way: Way;
  t: number;
  path: Point[];
  covered: number;
  speed: number;
  yaw: number;
  waits: number;
  view: { yaw: number; pitch: number; zoom: number };
  glides: { from: Vector3; to: Vector3; speed: Vector3; t: number; lasts: number } | null;
  arrived: number;
  ownEyes: boolean;
}
let walk: Walk | null = null;
const headAt = new Vector3(), fromPos = new Vector3(), chase = new Vector3(), fromQ = new Quaternion(), toQ = new Quaternion();
const INSIDE_DOOR = { x: 0.3, z: INNER - 3.32 };
const ENTRY = { ...HALL_BOUNDS };
const leafClear = (): number => clearOfLeaf(camera.position.x, INNER, HINGE_X, DOOR.w + 0.12);
const BEHIND_GUEST = 2.6, GLIDE_PACE = 1.55, WIDE_ENOUGH = 0.62;
let entering = false;
const CAMERA_ROOM = 0.22;
const easeEntry = (): void => {
  const far = walk?.way === 'in'
    ? INNER + 5
    : Math.min(INNER, Math.max(leafClear() + CAMERA_ROOM, player.z + 0.8));
  ENTRY.halfDepth = (far - HALL.z0) / 2;
  ENTRY.z = (far + HALL.z0) / 2;
};
const startWalk = (way: Way, path: Point[], waits = 0): void => {
  player.land();
  walk = { way, t: 0, path, covered: 0, speed: 0, yaw: player.character.group.rotation.y, waits, view: { yaw: view.yaw, pitch: view.pitch, zoom: view.zoom }, glides: null, arrived: 0, ownEyes: view.firstPerson };
};
const enterHouse = (): void => {
  player.standAt(PORCH.x, PORCH.z, player.character.group.rotation.y);
  goLevel(hallLevel);
  entering = true;
  view.setLevel(hallLevel.boxes, ENTRY);
  startWalk('in', wayIn({ x: PORCH.x, z: PORCH.z }, INSIDE_DOOR, INNER));
  view.yaw = 0; view.pitch = 0.22;
  if (view.firstPerson || view.zoom > BEHIND_GUEST) view.standOff(BEHIND_GUEST);
  view.snap();
};
const LEAF = { x: HINGE_X, z: INNER, w: DOOR.w };
const leaveHouse = (): void => {
  stopUsing();
  cancelDressing();
  counter.leave();
  stopTuning();
  shareBox.close();
  if (share.active) share.stop();
  showOn = false; leanIn = false; lean = 0; showLevel = 0;
  input.unlock();
  state.go('title');
  const { path, waits } = wayOut({ x: player.x, z: player.z }, PORCH, player.character.radius, LEAF);
  startWalk('out', path, waits);
  view.calm = true;
};
const followOut = (w: Walk, dt: number, passing: boolean): void => {
  const round = angleDelta(w.view.yaw, Math.PI), k = gently(w.t / (1.2 + 0.45 * Math.abs(round)));
  if (w.ownEyes) { const brow = (1 - k) * player.character.brow; headAt.x += Math.sin(w.yaw) * brow; headAt.z += Math.cos(w.yaw) * brow; }
  view.yaw = w.view.yaw + round * k;
  view.pitch = lerp(w.view.pitch, 0.22, k);
  view.zoom = lerp(w.view.zoom, BEHIND_GUEST, k);
  fromPos.copy(camera.position);
  view.update(dt, headAt);
  if (!w.glides) {
    if (!passing || dt <= 0) return;
    const speed = camera.position.clone().sub(fromPos).divideScalar(dt), from = camera.position.clone();
    arrival = 1; shotReady = false;
    streetCamera(0, engine.time);
    w.glides = { from, to: camera.position.clone(), speed, t: -dt, lasts: from.distanceTo(camera.position) / GLIDE_PACE };
  }
  const g = w.glides;
  g.t += dt;
  const u = Math.min(1, g.t / g.lasts);
  streetCamera(dt, engine.time);
  g.to.copy(camera.position);
  const by = (axis: 'x' | 'y' | 'z'): number => glide(g.from[axis], g.speed[axis] * g.lasts, camera.position[axis], u);
  camera.position.set(by('x'), by('y'), by('z'));
  lookAt.lerpVectors(view.focus, lookAt, gently((u - 0.4) / 0.6));
  camera.lookAt(lookAt);
  if (u >= 1 && w.arrived > 0.5 && doorOpen === 0) finishWalk();
};
const walkOn = (dt: number): void => {
  const w = walk!;
  w.t += dt;
  const length = pathLength(w.path), out = w.way === 'out', waiting = out && w.covered < w.waits;
  const until = out && w.covered <= w.waits && doorOpen < WIDE_ENOUGH ? w.waits : length;
  const going = w.t > (out ? 0.3 : 0.45) && w.covered < until && (!out || w.covered > 0 || Math.abs(angleDelta(w.yaw, 0)) < 0.9);
  w.speed = lerp(w.speed, going ? paceTo(until - w.covered, waiting ? BACK_PACE : WALK_PACE) : 0, damp(going ? 5 : 9, dt));
  w.covered = Math.min(until, w.covered + w.speed * dt);
  const at = along(w.path, w.covered);
  if (w.covered >= length) w.arrived += dt;
  const facing = w.arrived > 0 ? (out ? Math.atan2((w.glides?.to ?? camera.position).x - at.x, (w.glides?.to ?? camera.position).z - at.z) : Math.PI) : out && w.covered <= w.waits ? 0 : at.yaw;
  const turned = clamp(angleDelta(w.yaw, facing) * damp(6, dt), -TURN_PACE * dt, TURN_PACE * dt), back = waiting && Math.cos(at.yaw - w.yaw) < -0.3;
  w.yaw += turned;
  doorWanted = out ? w.t > 0.3 && w.covered >= opensAfter(w.path[0], w.waits) && !(at.z > FRONT + 0.2 && camera.position.z > INNER + 0.3) : camera.position.z > leafClear();
  const wider = ease(Math.min(1, doorOpen + 0.06)) * SWING;
  doorHeld = out && doorWanted && (leafTouches(at, player.character.radius, wider, LEAF) || leafTouches(camera.position, 0.15, wider, LEAF));
  player.x = at.x; player.z = at.z; player.yaw = w.yaw;
  player.character.place(at.x, at.z, w.yaw, 0);
  const tailLift = tailLiftAt(at.x, at.z, w.yaw, 0, player.character.tailReach);
  player.character.update(dt, { speed: w.speed, back, turn: out ? clamp(turned / Math.max(dt, 1e-4), -6, 6) : 0, seated: false, seat: null, gazeYaw: 0, gazePitch: 0, talking: voice.myLevel(), tailLift, tread: { floor: 0, at: (x, z) => treadAt(x, z, 0) } });
  player.character.group.visible = true;
  player.character.anchor(headAt);

  if (w.way === 'in') {
    const near = w.ownEyes ? intoEyes(length - w.covered) : 0, brow = near * player.character.brow;
    headAt.x += Math.sin(w.yaw) * brow; headAt.z += Math.cos(w.yaw) * brow;
    easeEntry();
    view.update(dt, headAt);
    camera.position.lerp(headAt, near);
    const follows = followsGuest(w.t);
    if (follows < 1) {
      chase.copy(camera.position); toQ.copy(camera.quaternion);
      streetCamera(dt, engine.time);
      camera.position.lerp(chase, follows);
      camera.quaternion.slerp(toQ, follows);
    }
    if (w.arrived > 0.25) finishWalk();
    return;
  }
  followOut(w, dt, at.z > INNER + 0.4);
};
const finishWalk = (): void => {
  const w = walk!;
  walk = null;
  if (w.way === 'in') {
    player.standAt(player.x, player.z, w.yaw);
    if (w.ownEyes) view.standOff(0);
    state.go('room');
  } else {
    view.standOff(w.view.zoom);
    view.calm = false;
    if (session.online) session.close();
    cinema.clear();
    pastimes.empty();
    for (const name of Object.keys(plates) as PropName[]) plates[name].show(RESTING[name]);
    hud.setOnline(false); hud.setHost(false, false, false); hud.setRoom(null);
    voice.detachAll();
    taken.clear();
    for (const p of players) p.setPresent(false);
    attend();
    listPeople();
  }
};

let using: PropName | null = null;
let calling: PropName | null = null;
let usingView = 0;
const propShot: Shot = { from: new Vector3(), at: new Vector3() };
const PROP_PROMPTS: Record<PropName, string> = { book: 'Sign the guest book', phone: 'Use the telephone', board: 'See the rooms open tonight' };
const atProp = (): PropName | null => (level !== hallLevel || player.seat || here.size < players.length ? null : propAt(player.x, player.z));
const invitation = (): MenuStep => ({ step: 'invite', code: session.code, open: session.isPublic, about: session.about, out: session.keptOut.length });
const propStep = (name: PropName): MenuStep => {
  const invited = validCode(roomParam) ? roomParam : '';
  if (session.online && session.me >= 0) return name === 'book' && session.isHost ? invitation() : { step: 'inside', code: session.code, host: session.isHost };
  if (name === 'board') return RESTING.board;
  return name === 'book' ? { step: 'host' } : { step: 'code', code: invited };
};
const startUsing = (name: PropName): void => {
  using = name; closing = false;
  if (name === 'board') houses.open();
  const s = PROPS[name].stand;
  player.standAt(s.x, s.z, s.yaw);
  player.still = true;
  const p = plates[name];
  p.active = true;
  hud.setUsing(true);
  p.say('');
  p.show(propStep(name));
  const face = hall.faces[name];
  face.updateWorldMatrix(true, false);
  face.getWorldPosition(propShot.at);
  const out = new Vector3(0, 0, 1).transformDirection(face.matrixWorld);
  const span = 0.75 * face.scale.x;
  propShot.from.copy(propShot.at).addScaledVector(out, Math.max(0.6, backFor(span * 2.1, span * 1.8)));
  input.unlock();
};
const stopUsing = (): void => {
  if (!using) return;
  const p = plates[using];
  p.active = false;
  p.say('');
  if (calling !== using) p.show(RESTING[using]);
  if (using === 'board') houses.search('');
  using = null;
  hud.setUsing(false);
  player.still = false;
  canvas.style.cursor = '';
  input.lock();
};
const tell = (text: string): void => { if (using) plates[using].say(text); else hud.say(text); };

let finished = false, tankReady = false;
const here = new Set([first]);
const notYet = (): Object3D[] => [...(tankReady ? [] : [hall.games.tank.object]), room.group, screen.object, ...players.filter((p) => p !== player).map((p) => p.character.group)];
const openStairs = closeStairs(LEVELS);
let heading: { to: number; then: () => void } | null = null;
const whenHere = (to: number, then: () => void): void => { if (here.has(to)) { heading = null; then(); } else heading = { to, then }; };
const arrive = async (i: number): Promise<void> => {
  const built = await meshed[i], look = looksAtFirst[i], p = players[i], into = new Character(dressed(i, look), mats, quality, built, true);
  await chores.add([() => into.dressing.next().done === true]);
  if (sameLook(wears[i], look)) {
    const was = p.character;
    scene.add(into.group);
    p.change(into);
    heed(p);
    was.dispose();
  } else into.dispose();
  here.add(i);
  if (heading?.to === i) whenHere(i, heading.then);
};
const gathered = Promise.all(players.map((_, i) => (here.has(i) ? null : arrive(i)))).then(() => mark('guestsHere'));
const tryDoor = (): void => {
  if (walk || state.current !== 'title' || !open) return;
  if (account.known && mayEnter(account.standing) && settings.name) stepInside(); else hud.arrival.ask();
};
const turnArrival = (by: -1 | 1): void => {
  if (walk || state.current !== 'title' || !open || strangerAtDoor()) return;
  const n = players.length, to = ((heading?.to ?? players.indexOf(player)) + by + n) % n;
  choseHere = true;
  callGuests();
  whenHere(to, () => {
    wear(to);
    hud.arrival.setGuest(player.character.name);
    settings.guest = player.character.name;
    saveSettings(settings);
  });
};
const stepInside = (): void => {
  if (walk || state.current !== 'title' || !open) return;
  session.callMe(settings.name);
  void closet.goesAs(player.character.name);
  input.lock();
  enterHouse();
  music = true;
  if (!session.online) tuneTo(Math.floor(Math.random() * CHANNELS.length), true);
  if (invitedOnce || !validCode(roomParam) || session.online) return;
  invitedOnce = true;
  hud.say(`Joining room ${roomParam}`);
  menuActions.join(roomParam);
};
let invitedOnce = false, closing = false;
let cameAs = '';
const callSays = (text: string, important = false): void => {
  if (calling && using === calling) plates[calling].say(text);
  else if (text) hud.say(text, important);
};
const copyLink = (): void => {
  if (!session.code) return;
  void navigator.clipboard.writeText(inviteLink(session.code)).then(() => tell('Invite link copied'), () => tell('Could not copy the link'));
};
Object.assign(menuActions, {
  host: (open: boolean) => {
    if (session.online) return;
    const book = plates.book;
    armVoice();
    book.say('');
    book.show({ step: 'busy', text: 'Opening the room' });
    session.host(players.indexOf(player), open).then(
      (code) => {
        hud.setOnline(true); netLine();
        if (using === 'book') book.show(invitation());
        hud.say(`${open ? 'Public' : 'Private'} room ${code} is open`);
      },
      (why: Error) => { book.say(why.message === TOO_MANY || why.message === STRANGER ? why.message : 'Could not open the room. Check the connection and try again.'); book.show({ step: 'host' }); },
    );
  },
  join: (code: string) => {
    const from = using ?? 'phone', where = plates[from];
    if (!validCode(code)) { where.say('A room code is six letters and numbers'); return; }
    if (session.online) { where.say(`You are in room ${session.code} already`); return; }
    calling = from;
    taken.clear();
    armVoice();
    where.say('');
    where.show({ step: 'busy', text: `Ringing room ${code}` });
    session.join(code);
  },
  setPublic: (on: boolean) => {
    if (!session.isHost) return;
    session.setPublic(on);
    if (using === 'book') plates.book.show(propStep('book'));
    tell(on ? 'This room is on the board in the hall now, under your name' : 'Off the list. Whoever has the code can still come in');
  },
  page: (by: -1 | 1) => houses.turn(by),
  find: (text: string) => houses.search(text),
  quit: () => {
    const others = taken.size - 1;
    if (using && session.isHost && others > 0 && !closing) { closing = true; plates[using].show({ step: 'closing', others }); return; }
    const said = session.isHost ? 'Your room is closed' : `You left room ${session.code}`;
    closing = false;
    if (session.isHost) houses.closed(session.code);
    session.quit();
    hud.say(said);
  },
  turn: (by: -1 | 1) => {
    const i = free((players.indexOf(player) + by + players.length) % players.length, by);
    if (i < 0 || !calling) return;
    wear(i);
    plates[calling].show({ step: 'pick', name: player.character.name, go: 'Ask for them' });
  },
  confirm: () => {
    if (!calling) return;
    plates[calling].show({ step: 'busy', text: `Asking for the ${player.character.name}` });
    session.pick(players.indexOf(player));
  },
  copyLink,
  newCode: async () => {
    const from = session.code, made = await session.newCode();
    if (made) { houses.closed(from); hud.say(`The new code is ${session.code}. ${from} lets nobody in any more`); }
    else if (session.isHost) hud.say('Could not make a new code. The old one still works');
  },
  feedback: () => feedbackBox.show(),
  giveHost: (i: number) => session.giveHost(i),
  remove: (i: number) => {
    const name = nameOf(i);
    if (pastimes.playsForCoins(i)) { hud.say(`You are playing ${name} for coins. Finish the game first`); return; }
    if (session.remove(i)) hud.say(`${name} is out until this room closes. The guest book can let them back in`);
  },
  letIn: (k: string) => {
    const name = session.keptOut.find((o) => o.k === k)?.name;
    session.letIn(k);
    if (using === 'book') plates.book.show({ step: 'out', out: session.keptOut });
    if (name) tell(`${name} may come in again`);
  },
  setAbout: (text: string) => {
    session.setAbout(text);
    if (using === 'book') plates.book.show(invitation());
    tell(session.about ? 'It is on the board now' : 'Only your name is on the board now');
  },
  leaf: (to: 'invite' | 'about' | 'out') => {
    if (using !== 'book' || !session.isHost) return;
    plates.book.say('');
    plates.book.show(to === 'about' ? { step: 'about', about: session.about } : to === 'out' ? { step: 'out', out: session.keptOut } : invitation());
  },
  giveRemote: (i: number | null) => run({ do: 'give', to: i ?? session.me }),
  back: () => {
    if (calling && calling === using && session.me < 0) { session.close(); calling = null; }
    stopUsing();
  },
} satisfies MenuActions);
const hud = new Hud(document.body, input.bindings, menuActions, (volume, muted) => {
  settings.volume = volume; settings.muted = muted;
  saveSettings(settings);
  applySound();
}, (volume) => {
  settings.houseSounds = volume;
  saveSettings(settings);
  applySound();
}, (i, volume, muted) => {
  const setting = { volume, muted };
  settings.voices[voiceKey(i)] = setting;
  saveSettings(settings);
  voice.set(i, setting);
});
const voice = new Voice();
voice.onTrack = (track) => session.swapVoice(track);
const nameOf = (i: number): string => (players[i] === player ? settings.name || 'Guest' : session.nameOf(i));
const comings = new Comings();
const voiceKey = (i: number): string => `person ${nameOf(i)}`;
const voiceOf = (i: number): { volume: number; muted: boolean } => settings.voices[voiceKey(i)] ?? { volume: 1, muted: false };
const ALONE = { mic: 'The microphone works in a shared room. Open or join one in the hall', chat: 'Chat works in a shared room. Open or join one in the hall' };
const MIC_SAYS: Record<Mic, string> = {
  on: 'Microphone is on', off: 'Microphone is off', unarmed: ALONE.mic,
  blocked: 'Your browser is blocking the microphone. Allow it beside the address, then press B',
  missing: 'No microphone found. Plug one in, then press B',
  busy: 'The microphone did not start. Another app may be using it',
};
const armVoice = (): void => { voice.arm(); session.setVoice(voice.out); };
const listPeople = (): void => hud.people.show(session.online && session.me >= 0 ? [...taken].sort((a, b) => a - b).map((i) => ({ i, name: nameOf(i), guest: players[i].character.name, host: i === session.hostIndex, you: i === session.me, ...voiceOf(i) })) : [], session.isHost, cinema.reel && { holder: cinema.holder, may: cinema.may('give') });
const state = new StateMachine('title');
hud.setState('title');
hud.setTaught(settings.taught);
settings.name = cleanName(settings.name);
hud.mountArrival(settings.name, {
  turn: (by) => turnArrival(by),
  write: (text) => outside.writePlate(text),
  name: (name) => { if (settings.name !== name) { settings.name = name; saveSettings(settings); } },
  nick: (nick) => void closet.callsMe(nick),
  done: () => canvas.focus(),
});
hud.arrival.setGuest(player.character.name);

hud.arrival.mountAccount(new AccountStrip({ enter: (door) => account.enter(door, validCode(roomParam) ? roomParam : null), leave: () => void account.leave(), rename: () => hud.arrival.rename() }));
let choseHere = false;
const showStanding = (): void => { if (account.known) hud.arrival.setStanding(account.standing, settings.nick); else hud.arrival.setWaiting(account.silent); };
const closet = new Closet(settings, () => saveSettings(settings), (guest) => {
  showStanding();
  const last = CAST_NAMES.indexOf(guest);
  if (players[last] && !choseHere && !walk && state.current === 'title') { callGuests(); whenHere(last, () => { wear(last); hud.arrival.setGuest(guest); settings.guest = guest; saveSettings(settings); }); }
  const i = players.indexOf(player);
  void redress(i, trying.get(i) ?? mine(i));
  if (dressing) showDressing();
});
const purse = new Purse((coins, gained, full) => hud.setCoins(coins, gained, full), undefined, (owned) => {
  if (owned.length === settings.owned.length && owned.every((o) => settings.owned.includes(o))) return;
  settings.owned = [...owned];
  saveSettings(settings);
  const i = players.indexOf(player);
  void redress(i, trying.get(i) ?? mine(i));
  if (dressing) showDressing();
}, () => void account.look());
account.onChange = () => {
  showStanding();
  if (!account.known) return;
  void closet.opens(account.standing.user);
  void purse.opens(account.standing.user);
};
void account.look();

let layoutKnown = false;
const useLayout = (layout: Layout): void => { layoutKnown = true; hud.setLayout(layout); };
if (settings.layout !== 'auto') useLayout(settings.layout);
else void detectLayout().then((l) => { if (l) useLayout(l); });
input.onLayoutHint((l) => { if (!layoutKnown && settings.layout === 'auto') useLayout(l); });

let testCamera: { from: [number, number, number]; at: [number, number, number] } | null = null;
const share = new ScreenShare();
share.onChange = (active) => {
  screen.setSource(active ? share : null);
  if (active) cinema.giveWay();
  showOn = active || cinema.reel !== null;
  session.setShow(showOn);
  if (share.own && share.source) session.startShare(share.source);
  else if (!active) session.stopShare();
};

const taken = new Set<number>();
const wellBox = new Box3(new Vector3(WELL.x0, UP - 0.4, WELL.z0), new Vector3(WELL.x1, UP + 1.3, WELL.z1));
const doorways = new ViewThrough(OPENINGS, roomOf, standsIn);
const frustum = new Frustum(), sightMatrix = new Matrix4();
const groundInView = (): boolean => {
  if (camera.position.y < UP + 0.1) return true;
  return frustum.setFromProjectionMatrix(sightMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth).intersectsBox(wellBox);
};

const allSeats = [...room.seats, ...hall.seats];
const seen = (other: Player): boolean => {
  if (!other.present || !other.remote || other.remote.z > INNER) return false;
  return level === stairsLevel || (level === hallLevel) === other.remote.y < UP / 2;
};
const session = new Session(players.length, {
  door: (now, refused) => {
    taken.clear();
    for (const i of now) taken.add(i);
    attend();
    const where = plates[calling ?? 'phone'], mine = players.indexOf(player);
    if (!refused && !taken.has(mine)) {
      where.show({ step: 'busy', text: `Asking for the ${player.character.name}` });
      session.pick(mine);
      return;
    }
    if (dressing) stopDressing();
    const other = free(mine, 1);
    if (other < 0) { callSays('That room is full', true); session.close(); return; }
    const was = player.character.name;
    wear(other);
    if (!calling || using !== calling) {
      cameAs = `Someone there was already the ${was}, so you came as the ${player.character.name}: the mirror in the hall changes that. `;
      where.show({ step: 'busy', text: `Asking for the ${player.character.name}` });
      session.pick(other);
      return;
    }
    where.say(refused ? 'Someone just took that guest. Choose another.' : `Someone there is the ${was}. Choose another guest.`);
    where.show({ step: 'pick', name: player.character.name, go: 'Ask for them' });
  },
  assigned: (i) => {
    if (players[i] !== player) wear(i);
    if (dressing) stopDressing();
    player.remote = null;
    hud.setOnline(true);
    if (calling) {
      const was = calling;
      calling = null;
      plates[was].say('');
      if (using === was) plates[was].show({ step: 'inside', code: session.code, host: false });
      else { plates[was].show(RESTING[was]); hud.say(`You are in room ${session.code}. ${cameAs}The film is upstairs: take the stairs in the corner. The bar is through the arch.`); }
      cameAs = '';
    }
  },
  closed: (reason) => {
    taken.clear();
    comings.forget();
    pastimes.gone();
    cameAs = '';
    attend();
    if (!share.own && share.active) share.stop();
    hud.setOnline(false);
    if (calling) {
      const was = calling;
      calling = null;
      if (using === was) plates[was].say(reason); else hud.say(reason, true);
      plates[was].show(using === was ? propStep(was) : RESTING[was]);
    } else if (state.current !== 'title') hud.say(reason, true);
    if (using) plates[using].show(propStep(using));
    hud.setHost(false, false, false);
    voice.detachAll();
    listPeople();
  },
  roster: (guests) => {
    taken.clear();
    for (const i of guests) taken.add(i);
    for (const { i, name } of comings.roster(new Map(guests.filter((i) => i !== session.me).map((i) => [i, session.nameOf(i)])))) hud.say(`${name} came in as the ${players[i].character.name}`);
    players.forEach((p, i) => { if (p !== player && !taken.has(i)) pastimes.gone(i); });
    cinema.roster(guests);
    attend();
    if (dressing) showDressing();
    remoteWas = { id: cinema.reel?.clip.id ?? '', holder: cinema.holder };
    if (dressing && !dressing.asked && players.indexOf(player) !== dressing.from && taken.has(players.indexOf(player))) nextGuest(1);
    netLine();
    listPeople();
  },
  show: (on) => { showOn = on || share.active || cinema.reel !== null; },
  arrived: (i) => { session.tellReel(cinema.reel, [...cinema.next], i); pastimes.arrived(i); },
  notes: (by, n) => pastimes.hearNotes(by, n),
  dealt: (d) => pastimes.hearDealt(d),
  table: (t) => pastimes.hearTable(t),
  bet: (by, what, spot) => pastimes.askedBet(by, what, spot),
  wheel: (w) => pastimes.hearWheel(w),
  dart: (by, what, x, y) => pastimes.askedDart(by, what, x, y),
  darts: (m) => pastimes.hearDarts(m),
  chessmove: (by, what, spot) => pastimes.askedChess(by, what, spot),
  chess: (m) => pastimes.hearChess(m),
  pull: (by, nth, what, spot) => pastimes.askedPull(by, nth, what, spot),
  slots: (nth, m) => pastimes.hearSlots(nth, m),
  lay: (by, dish) => pastimes.askedLay(by, dish),
  lift: (by, id) => pastimes.askedLift(by, id),
  spread: (s) => pastimes.hearSpread(s),
  feed: (by) => pastimes.askedFeed(by),
  fed: (by) => pastimes.hearFed(by),
  reel: (reel, next) => cinema.hear(reel, next),
  ask: (by, ask) => cinema.asked(by, ask),
  cue: (by, mark, ok) => cinema.cued(by, mark, ok),
  ownTime: (ahead) => cinema.takeOver(ahead),
  channel: (i) => { offAir = 0; tuneTo(i, false); },
  swapped: (from, to) => {
    if (to !== from) cinema.swapped(from, to);
    if (dressing?.asked && from === dressing.from) {
      if (to === from) { dressing.asked = false; wear(from); showDressing('Someone just took that guest'); }
      else stopDressing();
      return;
    }
    if (to === from) return;
    players[to].standInFor(players[from]);
    voice.move(from, to);
    voice.set(to, voiceOf(to));
    if (dressing && players[to] === player) { taken.add(to); nextGuest(1); }
  },
  voice: (i, stream) => { if (stream) voice.attach(i, stream, voiceOf(i)); else voice.detach(i); },
  chat: (by, text) => chat.add(nameOf(by), text),
  unshare: (by) => { if (share.own) share.stop(); hud.say(by === 'host' ? 'The host ended your screen share' : 'Somebody else is sharing now, so your screen share stopped'); },
  opened: (on) => hud.say(on ? 'The host made this room public: anyone can come in' : 'The host made this room private'),
  moved: (from, to) => {
    if (params.get('room')?.toUpperCase() !== from) return;
    params.set('room', to);
    history.replaceState(history.state, '', `?${params}${location.hash}`);
  },
  listed: () => houses.refresh(),
  unlisted: () => tell('This room could not be put on the public list. Friends can still come in with the code'),
  changed: () => { netLine(); listPeople(); session.setShow(showOn); },
  state: (s) => {
    const p = players[s.i];
    if (!p || p === player) return;
    p.hold = hearHold(s.h, p.hold);
    pastimes.hearGiving(s.i, s.o, s.k);
    void redress(s.i, lookOf(s.w, s.a));
    p.hear({ x: s.x, z: s.z, yaw: s.yaw, gazeYaw: s.gy, gazePitch: s.gp, y: s.y, jump: s.j, emote: s.e !== undefined && EMOTES[s.e] ? { what: EMOTES[s.e], t: s.et!, dance: s.d === undefined ? undefined : DANCES[s.d] } : undefined });
    p.setSeat(s.seat >= 0 ? allSeats[s.seat] ?? null : null);
  },
  screen: (stream) => { if (stream) { cinema.giveWay(); share.watch(stream); } else if (!share.own) share.stop(); },
  note: (text) => { hud.say(text, true); netLine(); },
});
const netLine = (): void => {
  if (!session.online || session.me < 0) { hud.setRoom(null); return; }
  hud.setRoom(session.code);
  hud.setHost(session.isHost, session.locked, session.isPublic);
};
const snapshot = (): GuestState => {
  const g = player.gaze, doing = player.emoting;
  return { i: session.me, x: player.x, z: player.z, yaw: player.yaw, seat: player.seat ? allSeats.indexOf(player.seat) : -1, gy: g.yaw, gp: g.pitch, y: walk ? 0 : player.floor, ...(player.jumping !== null && { j: player.jumping }), ...(doing && { e: EMOTES.indexOf(doing.what), et: doing.t, ...(doing.dance && { d: DANCES.indexOf(doing.dance) }) }), ...(player.hold && { h: tellHold(player.hold) }), ...pastimes.saying, ...tellLook(mine(session.me)) };
};
setInterval(() => { if (session.online && session.me >= 0) session.sendState(snapshot()); }, 66);
const roomParam = (params.get('room') ?? '').toUpperCase();
const talkers = new Talkers(hud.element, sight);
const chat = new Chat(hud.corner, (text) => { if (session.say(text)) chat.add(nameOf(players.indexOf(player)), text); else hud.say('Not so fast: that was not sent. Wait a few seconds'); }, () => canvas.focus());
const gramophoneAt = LAYOUT.find((p) => p.prop === 'gramophone')!;
let channel = Math.floor(Math.random() * CHANNELS.length);
session.setChannel(channel);
const tube = new Tube(document.body, canvas, CHANNELS[channel]?.id ?? '');

let offAir = 0;
let music = true;
const HORN_FRONT = 0.85;
const HORN_NEAR = { x: gramophoneAt.x + Math.sin(gramophoneAt.yaw) * HORN_FRONT, z: gramophoneAt.z + Math.cos(gramophoneAt.yaw) * HORN_FRONT, reach: 0.9 };
const tuneTo = (i: number, tell: boolean): void => {
  if (!CHANNELS.length) return;
  channel = ((i % CHANNELS.length) + CHANNELS.length) % CHANNELS.length;
  tube.tune(CHANNELS[channel].id);
  if (tell) session.setChannel(channel);
  if (tuning) showTuning();
};
tube.onDead = () => {
  if (++offAir >= CHANNELS.length) { hud.say('None of the gramophone\'s channels is on the air'); return; }
  hud.say(`${CHANNELS[channel].name} is off the air`);
  tuneTo(channel + 1, !session.online || session.isHost);
};
let tuning = false;
const screenTaken = (): boolean => share.active || cinema.reel !== null;
const atGramophone = (): boolean => {
  if (!CHANNELS.length || screenTaken() || level !== roomLevel || player.seat || Math.hypot(player.x - HORN_NEAR.x, player.z - HORN_NEAR.z) >= HORN_NEAR.reach) return false;
  const seat = player.seatInReach();
  return !seat || looksAt(player, view.yaw, gramophoneAt, seat);
};
const showTuning = (): void => hud.setChooser({ label: music ? `Channel ${channel + 1} of ${CHANNELS.length}` : 'Off', name: CHANNELS[channel].name, confirm: '', leave: 'Step away', wide: true, more: [{ action: 'music', text: music ? 'Turn it off' : 'Turn it on' }] });
const playMusic = (on: boolean): void => {
  music = on;
  if (tuning) showTuning();
  else hud.say(!on ? 'The gramophone is off' : screenTaken() ? 'The gramophone comes on when the big screen is free' : 'The gramophone is on');
};
const startTuning = (): void => {
  tuning = true;
  playMusic(true);
};
const stopTuning = (): void => { tuning = false; hud.setChooser(null); };
const turnChannel = (by: -1 | 1): void => {
  offAir = 0;
  music = true;
  room.gramophone.wind(by);
  tuneTo(channel + by, true);
};
const stage = new Stage(document.body, canvas);
const bigScreen = screen.corners();
let reelWas = '';
let remoteWas = { id: '', holder: -1 };
const sayRemote = (id: string): void => {
  const was = remoteWas, holder = cinema.holder;
  if (id === was.id && holder === was.holder) return;
  remoteWas = { id, holder };
  listPeople();
  if (session.online && id && id === was.id) hud.say(cinema.mine ? 'You have the remote' : `${nameOf(holder)} has the remote`);
};
const cinema = new Cinema({
  now: () => session.clock.now(),
  master: () => !session.online || session.isHost,
  me: () => (session.online ? session.me : players.indexOf(player)),
  host: () => (session.online ? session.hostIndex : players.indexOf(player)),
  locked: () => session.online && session.locked,
  everyone: () => (session.online ? [...taken] : [players.indexOf(player)]),
  askHost: (ask) => session.askHost(ask),
  tellCue: (mark, ok) => session.tellCue(mark, ok),
  tellReel: (reel, next) => session.tellReel(reel, next),
  changed: () => {
    const id = cinema.reel?.clip.id ?? '';
    sayRemote(id);
    if (id === reelWas) return;
    reelWas = id;
    if (id && share.active) { if (share.own) share.stop(); else session.endShare(); }
    showOn = share.active || id !== '';
    session.setShow(showOn);
  },
  say: (text) => hud.say(text),
}, stage);
const wishes = (): void => {
  cinema.setSubtitles({ code: settings.subtitles, size: settings.subtitleSize });
  const want = settings.height || (innerWidth * devicePixelRatio >= 1700 ? 1080 : 720);
  cinema.setHeight(HEIGHTS.find((h) => h <= want) ?? 480);
};
const skipBy = (by: number): void => {
  if (cinema.here?.skips === false && !cinema.reel?.live) { hud.say('This video can only play from start to end'); return; }
  run({ do: 'seek', at: Math.max(0, cinema.at + by) });
};
const run = (ask: Parameters<Cinema['ask']>[0]): void => {
  if (!cinema.ask(ask)) hud.say(cinema.reel?.live && cinema.mine ? 'This is live: there is nothing to skip to' : `${nameOf(cinema.holder)} has the remote${cinema.may('give') ? '. Take it back in the film\'s controls' : ''}`);
};
const toggleFilm = (): void => run({ do: cinema.reel?.paused ? 'play' : 'pause' });
const chooseSubtitles = (s: Subtitles): void => { settings.subtitles = s.code; settings.subtitleSize = s.size; saveSettings(settings); wishes(); cinema.setSubtitles(s, true); };
const strip = new Strip(hud.element, {
  toggle: toggleFilm, skip: skipBy,
  seek: (at) => { if (at > (cinema.here?.ready ?? Infinity)) hud.say('That part of the video is not here yet'); run({ do: 'seek', at }); },
  rate: (rate) => run({ do: 'rate', rate }), repeat: (on) => run({ do: 'repeat', on }),
  volume: (v) => { settings.volume = v; settings.muted = false; saveSettings(settings); applySound(); },
  subtitles: chooseSubtitles,
  height: (h) => { settings.height = h; saveSettings(settings); wishes(); },
  add: (files) => void addSubtitles(files), shift: (s) => cinema.setShift(s),
  give: (i) => { if (i !== cinema.holder) run({ do: 'give', to: i }); },
  list: () => toggleShow(),
  room: () => act('view'),
});
const givings = new Map<string, Giving>();
const addSubtitles = async (files: File[]): Promise<void> => {
  const reel = cinema.reel, here = cinema.here;
  if (!reel || !here?.draws) return;
  const { id } = reel.clip, { tracks, why } = await readFiles(files, here.tracks.map((t) => t.name));
  if (cinema.reel?.clip.id !== id) return;
  if (!tracks.length) { hud.say(why); return; }
  cinema.addOwn(tracks);
  chooseSubtitles({ code: tracks.at(-1)!.code, size: settings.subtitleSize });
  if (!cinema.may('words')) { hud.say(why || 'Subtitles added, for you alone'); return; }
  const others = session.online;
  if (!others) hud.say(why || 'Subtitles added');
  const giving = givings.get(id) ?? new Giving(() => films.get(id)?.film.place ?? null);
  givings.set(id, giving);
  try {
    const ref = await giving.give(cinema.lend(tracks));
    if (cinema.ask({ do: 'words', id, ref }) && others) hud.say(why || 'Subtitles added for everyone');
  } catch (e) { if (others) hud.say(`Only you have these subtitles. ${e instanceof Refusal ? e.message : 'They could not be sent to the others'}`, true); }
};
let draft: Sending | null = null, draftNote = '';
const films = new Map<string, { film: Sending; seen: number }>();
const FORGET = 45000;
const mayAdd = (): boolean => !(session.online && session.locked && !session.isHost);
const showDraft = (): void => {
  const d = draft;
  if (!d) { shareBox.setVideo(null); return; }
  const look = d.look, minutes = look ? Math.max(1, Math.round(look.long / 60)) : 0, h = Math.floor(minutes / 60);
  shareBox.setVideo({
    name: d.title, about: look ? `${h ? `${h} h ${minutes % 60}` : minutes} min, ${look.width} × ${look.height}` : d.state === 'looking' ? 'Looking at the file' : '',
    subtitles: d.named.map((t) => t.name), pick: d.pick, sounds: d.sounds, sound: d.sound,
    note: d.state === 'failed' ? d.why : d.state === 'starting' ? `Getting it ready, ${d.nearly}%` : draftNote || d.warning,
    can: d.state === 'ready', busy: d.state === 'starting',
  });
};
const dropDraft = (): void => { draft?.stop(); draft = null; draftNote = ''; showDraft(); };
const startDraft = async (): Promise<void> => {
  const d = draft;
  if (!d || d.state !== 'ready') return;
  const why = await d.start();
  if (d !== draft) return;
  if (why || !d.id) { if (!shareBox.open) { dropDraft(); hud.say(why); } return; }
  const clip = { id: newKey(), kind: 'film' as const, ref: d.id, title: d.title, by: -1, from: 0 }, first = cinema.reel === null;
  if (!cinema.ask({ do: 'add', clip })) { draftNote = ''; d.stop(); draft = null; showDraft(); hud.say(mayAdd() ? 'The list is full' : 'The host has locked sharing in this room'); return; }
  films.set(clip.id, { film: d, seen: performance.now() });
  draft = null; draftNote = '';
  showDraft();
  if (first && shareBox.open) shareBox.close();
};
setInterval(() => {
  const now = performance.now(), here = new Set([cinema.reel?.clip.id, ...cinema.next.map((c) => c.id)]);
  for (const [id, f] of films) {
    if (here.has(id)) f.seen = now; else if (now - f.seen > FORGET) { f.film.stop(); films.delete(id); }
  }
  for (const [id, g] of givings) if (here.has(id)) g.seen = now; else if (now - g.seen > FORGET) { g.stop(); givings.delete(id); }
}, 1000);
setInterval(() => {
  if (session.online && !session.isHost) return;
  const wanted = new Set([cinema.reel?.clip, ...cinema.next].flatMap((c) => (c?.kind === 'film' ? [c.ref] : [])));
  if (cinema.reel?.words) wanted.add(cinema.reel.words.split('/')[0]);
  for (const id of wanted) wantFilm(id);
}, 300_000);
addEventListener('beforeunload', (e) => { if ([...films.values()].some((f) => f.film.state === 'sending')) e.preventDefault(); });
addEventListener('pagehide', () => { draft?.stop(); if (!session.online || taken.size < 2) { for (const { film } of films.values()) film.stop(); for (const g of givings.values()) g.stop(); } });

const shareBox = new ShareBox(hud.element, STORE ? ACCEPT : '', {
  files: (files) => {
    const video = files.find((f) => !isSubtitles(f)), words = files.filter(isSubtitles);
    draftNote = '';
    if (video) {
      if (!mayAdd()) { hud.say('The host has locked sharing in this room'); return; }
      draft?.stop();
      const d = draft = new Sending(video, () => { if (d === draft) showDraft(); else if (d.state === 'failed' && d.why) { hud.say(d.why); d.why = ''; } });
    } else if (!draft) {
      if (cinema.here?.draws) void addSubtitles(words); else hud.say('Pick the video too, not only its subtitles');
      return;
    }
    const d = draft!;
    showDraft();
    if (words.length) void d.add(words).then((why) => { if (d === draft) { draftNote = why; showDraft(); } });
  },
  start: () => void startDraft(),
  back: dropDraft,
  pick: (i) => { if (draft) { draft.pick = i; showDraft(); } },
  sound: (n) => { if (draft) { draft.sound = n; showDraft(); } },
  add: async (line) => {
    const found = readLink(line, newKey());
    if ('why' in found) return found.why;
    const known = await lookUp(found.clip);
    if ('why' in known) return known.why;
    const first = cinema.reel === null;
    if (!cinema.ask({ do: 'add', clip: known.clip })) return session.online && session.locked && !session.isHost ? 'The host has locked sharing in this room' : 'The list is full';
    if (first) shareBox.close();
    return '';
  },
  screen: () => shareScreen(),
  stop: () => { run({ do: 'stop' }); shareBox.close(); },
  next: () => run({ do: 'next' }),
  drop: (id) => run({ do: 'drop', id }),
  closed: () => {
    if (draft && draft.state !== 'starting') dropDraft();
    hud.setSharing(false);
    canvas.focus();
    if (state.current === 'room' && !using && !(leanIn && cinema.reel)) { mouseFree = false; carryOn(); }
  },
});
const feedbackBox = new FeedbackBox(hud.element, () => settings.name, () => hud.say('Thank you, your feedback is on its way'));
void takesFeedback().then((yes) => { if (yes) hud.offerFeedback(); });
stage.onClick = () => { if (cinema.reel && cinema.mine) toggleFilm(); };
wishes();
addEventListener('resize', wishes);
let gramophonePower = 0;
const applySound = (): void => {
  const loud = settings.muted ? 0 : settings.volume;
  share.setSound(settings.volume, settings.muted); hud.setSound(settings.volume, settings.muted);
  cinema.setVolume(loud); strip.setSound(loud);
  sounds.setVolume(settings.houseSounds); hud.setHouse(settings.houseSounds);
};
const sounds = new HouseSounds();
for (const on of ['pointerdown', 'keydown'] as const) addEventListener(on, () => sounds.arm(), { capture: true, passive: true });
const near = (p: Player): boolean => p === player || (p.present && p.remote !== null && p.remote.z <= INNER);
function heed(p: Player): void {
  const at = p.character.group.position, who = p.character.name;
  p.character.listen({ clap: () => { if (near(p)) sounds.clap(at); }, laugh: (on) => { if (!on) sounds.hush(who); else if (near(p)) sounds.laugh(who, at); } });
}
players.forEach(heed);
const pastimes: Pastimes = new Pastimes({
  canvas, scene, mats, hud, input, session, sounds, players,
  bank: { get signedIn() { return purse.signedIn; }, get room() { return session.online && session.me >= 0 ? session.room : ''; }, plays(play) { return purse.plays({ ...play, room: this.room! }); }, counts: (coins) => purse.counts(coins), lays: (coins) => purse.lays(coins) },
  me: () => player, seats: hall.seats, near,
  downstairs: () => level === hallLevel && !walk && state.current === 'room', lookYaw: () => view.yaw, upstairs: () => level === roomLevel && !walk && state.current === 'room', coffee: room.coffee, games: hall.games, nameOf,
  tended: () => staff.tends, paused: () => state.current === 'paused', elsewhere: () => dressing !== null || counter.open || tuning || using !== null || leanIn || shareBox.open,
});
state.on(() => { if (state.current === 'paused') pastimes.pause(); else if (state.current !== 'room') pastimes.close(); });
const right = new Vector3();
const listen = (time: number): void => {
  right.setFromMatrixColumn(camera.matrixWorld, 0);
  sounds.update({ at: player.character.group.position, right, door: doorOpen, film: showLevel }, time, new Date());
};
applySound();
attend();
let wasBare = false;
let stripRoom = 0, boxRoom = 0, drawnAt = 0;
const theatre = document.createElement('div');
theatre.className = 'theatre';
document.body.insertBefore(theatre, document.body.querySelector('.hud'));
const learnt = { look: 0, walk: 0, x: 0, z: 0 };
let showOn = false, showLevel = 0, leanIn = false, lean = 0, fade = 1, readout = params.has('stats');

state.on((to) => {
  hud.setState(to);
  input.enabled = to === 'room';
});
input.enabled = false;

const carryOn = (): void => {
  state.go('room');
  if (pastimes.mouse) return;
  input.lock();
  window.setTimeout(() => { if (state.current === 'room' && !input.locked && !using) hud.say('Click to look around'); }, 400);
};
hud.onCarryOn = () => { carryOn(); share.resume(); voice.resume(); };
canvas.addEventListener('click', (e) => {
  if (counter.open) { if (ledger.point(e.clientX, e.clientY, camera)) ledger.press(); return; }
  if (dressing) { if (outfitter.point(e.clientX, e.clientY, camera)) outfitter.press(); return; }
  if (!layoutKnown && settings.layout === 'auto') void detectLayout().then((l) => { if (l && !layoutKnown) useLayout(l); });
  if (state.current === 'paused') carryOn();
  else if (state.current === 'room' && !input.locked && !using && !pastimes.mouse) input.lock();
  share.resume();
  voice.resume();
});
let mouseFree = false;
const freeMouse = (): void => { mouseFree = true; input.unlock(); };
const toggleMouse = (): void => {
  if (state.current !== 'room') return;
  if (!input.locked) { input.lock(); return; }
  mouseFree = true;
  input.unlock();
  hud.say('The mouse is free. Alt or a click takes it back');
};
document.addEventListener('pointerlockchange', () => {
  hud.setMouse(!input.locked);
  if (input.locked) {
    if (mouseFree && state.current === 'room') hud.say('The mouse looks around again');
    mouseFree = false;
    return;
  }
  if (state.current !== 'room' || using || mouseFree || pastimes.mouse) return;
  window.setTimeout(() => {
    if (input.locked || state.current !== 'room' || using || pastimes.mouse || !document.hasFocus() || document.hidden) return;
    cancelDressing(); counter.leave(); stopTuning(); state.go('paused');
  }, 120);
});
const isEmote = (action: Action): action is Emote => (EMOTES as readonly string[]).includes(action);
const act = (action: Action): void => {
  if ((action === 'pause' || action === 'jump') && (wheel.isOpen || dances.isOpen)) { wheel.close(); dances.close(); return; }
  if (using) return;
  if (action === 'fullscreen') { void toggleFullscreen(); return; }
  if (shareBox.open && (action === 'pause' || action === 'share')) { shareBox.close(); return; }
  if (strip.choosing && action === 'pause') { strip.choose(null); return; }
  if (action === 'give') { if (state.current === 'room' && !walk && !dressing && !tuning && !using && !shareBox.open) pastimes.give(); return; }
  if (cinema.reel && !share.active && state.current === 'room' && (leanIn || shareBox.open)) {
    if (action === 'jump') { toggleFilm(); return; }
    if (action === 'left' || action === 'right') { skipBy(action === 'left' ? -10 : 10); return; }
    if (action === 'subtitles') { strip.choose('subtitles'); return; }
  }
  if (shareBox.open && !['mic', 'chat', 'lock'].includes(action)) return;
  if (dressing && action === 'pause') { cancelDressing(); return; }
  if (action === 'mouse') { if (!dressing) toggleMouse(); return; }
  if (counter.open && !['mic', 'chat', 'lock', 'music'].includes(action)) {
    if (action === 'left' || action === 'right' || action === 'forward' || action === 'back') ledger.move(action);
    else if (action === 'interact' || action === 'chat') { if (!ledger.press()) counter.act('interact'); }
    else counter.act(action);
    return;
  }
  if (state.current === 'room' && !walk && !dressing && !tuning && !leanIn && pastimes.act(action, player.seatInReach())) return;
  if (action === 'pause') {
    cancelDressing();
    counter.leave();
    stopTuning();
    if (state.current === 'room') { state.go('paused'); input.unlock(); }
    else if (state.current === 'paused') carryOn();
    return;
  }
  if (state.current === 'title') {
    if (action === 'left') turnArrival(-1);
    else if (action === 'right') turnArrival(1);
    return;
  }
  if (state.current === 'paused' && (action === 'view' || action === 'emotes')) carryOn();
  else if (state.current !== 'room' && !(state.current === 'paused' && ['mic', 'share', 'chat', 'lock'].includes(action))) return;
  if (tuning) {
    if (action === 'left') turnChannel(-1);
    else if (action === 'right') turnChannel(1);
    else if (action === 'music') playMusic(!music);
    else if (action === 'jump') stopTuning();
    return;
  }
  if (dressing) {
    if (action === 'left' || action === 'right' || action === 'forward' || action === 'back') outfitter.move(action);
    else if (action === 'interact' || action === 'chat') outfitter.press();
    else if (action === 'jump') confirmDressing();
    else if (action === 'drop') cancelDressing();
    return;
  }
  if (action === 'interact') {
    if (leanIn || player.aloft || player.seat) return;
    const prop = atProp();
    if (prop) startUsing(prop);
    else if (atMirror()) startDressing();
    else if (atShop()) enterShop();
    else if (atDoor()) leaveHouse();
    else if (atGramophone()) startTuning();
    else player.interact();
  }
  else if (action === 'jump') { if (leanIn) act('view'); else if (player.seat) player.interact(); else if (!walk) player.jump(); }
  else if (action === 'emotes') { if (!walk) { dances.close(); wheel.open(); } }
  else if (isEmote(action)) {
    if (action !== 'dance') { if (!walk) player.emote(action); }
    else if (player.seat) hud.say('Stand up to dance');
    else if (!walk) { wheel.close(); dances.open(); }
  }
  else if (action === 'share') toggleShow(); else if (action === 'lock') session.setLock(!session.locked);
  else if (action === 'mic') {
    if (!session.online) hud.say(ALONE.mic);
    else void voice.toggleMic().then((mic) => { hud.setMic(voice.micOn); hud.say(MIC_SAYS[mic]); });
  }
  else if (action === 'chat') { if (session.online) chat.open(); else hud.say(ALONE.chat); }
  else if (action === 'music') playMusic(!music);
  else if (action === 'view') {
    if (level !== roomLevel && !leanIn) { hud.say('The big screen is upstairs'); return; }
    leanIn = !leanIn;
    if (leanIn && cinema.reel && !share.active) freeMouse();
    else if (!leanIn && mouseFree) { mouseFree = false; input.lock(); }
  }
};
input.onAction(act);
hud.onPress = (action) => { act(action); if (action === 'emotes' && wheel.isOpen) wheel.open(true); };
const wheel = hud.mountWheel(EMOTE_CHOICES, (emote) => { if (emote === 'dance') dance(); else act(emote); });
const dances = hud.mountWheel(DANCE_CHOICES, (name) => { toldOfDances = true; dance(name); }, () => dance());
let toldOfDances = false;
const dance = (name?: DanceName): void => {
  if (player.seat) { hud.say('Stand up to dance'); return; }
  player.emote('dance', name);
  if (!toldOfDances && player.emoting?.what === 'dance') { toldOfDances = true; hud.say('Hold 4 for the other dances'); }
};
input.onRelease((action) => { if (action === 'emotes') wheel.released(true); else if (action === 'dance') dances.released(true); });
addEventListener('blur', () => { wheel.released(false); dances.released(false); });
state.on(() => { wheel.close(); dances.close(); });
for (const p of players) p.rhythm = () => beatAt(session.clock.now());
let lately: { what: Emote; name: string; at: number }[] = [];
for (const p of players) p.began = (what) => {
  if (!wasBare && !(p === player && view.inside)) return;
  const now = performance.now(), name = p === player ? 'You' : nameOf(players.indexOf(p));
  lately = [...lately.filter((l) => l.what === what && l.name !== name && now - l.at < 4000), { what, name, at: now }];
  hud.say(saysOf(what, lately.map((l) => l.name).sort((a, b) => Number(b === 'You') - Number(a === 'You'))));
};
const toggleShow = (): void => {
  if (share.own && share.active) { share.stop(); return; }
  if (showOn && !(cinema.reel && !share.active)) {
    if (session.online && !session.isHost) { hud.say('Only the host stops the show'); return; }
    showOn = false;
    session.setShow(false);
    return;
  }
  if (!session.mayShare && !cinema.reel) { hud.say('The host has locked sharing in this room'); return; }
  if (state.current === 'paused') state.go('room');
  hud.setSharing(true);
  shareBox.show();
  freeMouse();
};
const shareScreen = (): void => {
  if (!session.mayShare) { hud.say('The host has locked sharing in this room'); return; }
  void share.start().then((result) => {
    if (typeof result === 'object') hud.say(`The browser would not share the screen (${result.failed})`, true);
  });
};

addEventListener('keydown', (e) => {
  if (e.code === 'F3') { readout = !readout; e.preventDefault(); }
  else if (e.repeat) return;
  else if ((state.current === 'title' || state.current === 'paused') && (input.bindings.actionFor(e.code) === 'interact')) {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLButtonElement || e.target instanceof HTMLSelectElement) return;
    if (state.current === 'title') tryDoor();
    else { carryOn(); share.resume(); voice.resume(); }
    e.preventDefault();
  }
});

const leanFromQ = new Quaternion(), leanToQ = new Quaternion();
const focus = new Vector3();
const seatAt = new Vector3(), leanFrom = new Vector3(), leanAt = new Vector3(0, UP + SCREEN.y, -ROOM.halfDepth);
const NEAR_EYES = 0.55;
const frame = (dt: number, time: number): void => {
  paintDue(paintingTime(state.current, dt), (t) => renderer.initTexture(t));
  if (!finished && !fading && !walk) chores.one();
  if (!finished) queueMicrotask(() => { const now = performance.now(); waits.drew(now, cardDone(), () => performance.now()); });
  showLevel = lerp(showLevel, showOn ? 1 : 0, damp(2.2, dt));
  const house = houseLight(showLevel);
  const street = state.current === 'title';
  if (!walk) doorWanted = doorHeld = false;
  if (entering && !walk) {
    easeEntry();
    if (doorOpen === 0 || level !== hallLevel) { entering = false; view.setLevel(level.view?.boxes ?? level.boxes, level.view?.bounds ?? level.bounds); }
  }
  const p = camera.position;
  if (doorOpen > 0 && p.z < INNER + 0.05 && Math.hypot(p.x - HINGE_X, p.z - INNER) < DOOR.w + 0.1) doorWanted = true;
  lightTheNight(dt, house);
  room.lamps.forEach((l, i) => l.setLevel(house * (0.96 + 0.04 * Math.sin(time * 9 + i * 2))));
  dimmer.value = lights.lamps.reduce((sum, l) => sum + l.intensity, 0) / (LAMP_INTENSITY * lights.lamps.length);
  room.show(indoors > 0.001);
  hall.tick(time, camera.position, level === hallLevel && !street ? player : undefined);
  room.tick(time);
  const inRoom = state.current === 'room' || state.current === 'paused';
  const live = music && inRoom && showLevel < 0.5;
  const reel = share.active ? null : cinema.reel;
  tube.setOn(music && inRoom && !screenTaken());
  if (tuning && screenTaken()) stopTuning();
  cinema.setOn(inRoom && !share.active);
  screen.setOpen(reel !== null);
  gramophonePower = lerp(gramophonePower, live ? 1 : 0, damp(live ? 3.2 : 1.6, dt));
  tube.setVolume(live && !settings.muted ? (1 - showLevel * 2) * settings.volume * loudnessAt(Math.hypot(player.x - gramophoneAt.x, player.z - gramophoneAt.z)) : 0);
  room.gramophone.turn(dt * gramophonePower);
  room.projector.run(showLevel, dt);
  screen.update(time, showLevel);

  if (walk) {
    input.consumeLook();
    walkOn(dt);
    for (const other of players) if (other !== player) {
      other.character.group.visible = seen(other);
      other.update(dt, focus.set(player.x, player.floor + 1.4, player.z));
    }
  } else if (street) {
    streetCamera(dt, time);
    greet(player.character, dt);
    player.x = PORCH.x; player.z = PORCH.z;
    for (const other of players) if (other !== player) other.character.group.visible = false;
  } else {
    const look = input.consumeLook();
    pastimes.update(dt);
    for (const name of comings.tick(dt)) hud.say(`${name} left`);
    player.still = leanIn || shareBox.open || dressing !== null || counter.open || tuning || using !== null || pastimes.still;
    if (counter.on && !ledger.over) shopSpin += look.dx * 0.009;
    if (counter.open && look.wheel) ledger.turn(look.wheel > 0 ? 1 : -1);
    if (dressing && !outfitter.over) dressing.spin += look.dx * 0.009;
    if (dressing && look.wheel) outfitter.turn(look.wheel > 0 ? 1 : -1);
    player.facing = dressing ? Math.PI / 2 - 0.35 + dressing.spin : counter.open ? (counter.on ? Math.PI + 0.3 + shopSpin : 0) : pastimes.facing;
    if (!dressing && !counter.open && !leanIn && !using && !shareBox.open && !wheel.isOpen && !dances.isOpen && state.current !== 'paused' && !pastimes.look(look.dx, look.dy)) view.look(look.dx, look.dy, pastimes.step(look.wheel) ? 0 : look.wheel);
    if (!settings.taught) {
      learnt.look += Math.abs(look.dx) + Math.abs(look.dy);
      learnt.walk += Math.hypot(player.x - learnt.x, player.z - learnt.z);
      learnt.x = player.x; learnt.z = player.z;
      if (learnt.look > 600 && learnt.walk > 2.5) { settings.taught = true; saveSettings(settings); hud.setTaught(true); }
    }
    player.update(dt);
    player.eyes(focus);
    player.talking = voice.myLevel();
    for (const other of players) if (other !== player) {
      const level = other.present ? voice.level(players.indexOf(other)) : 0;
      other.talking = level;
      hud.people.speaking(players.indexOf(other), level > 0.15);
      other.character.group.visible = seen(other);
      other.update(dt, focus);
    }
    lean = lerp(lean, leanIn ? 1 : 0, damp(4, dt));
    if (lean > 0.002) {
      const pic = screen.pictureSize(), half = Math.tan((camera.fov * Math.PI) / 360);
      leanFrom.set(0, UP + SCREEN.y, -ROOM.halfDepth + 0.056 + Math.max(pic.h / 2 / half, pic.w / 2 / (half * camera.aspect)));
      camera.position.lerp(leanFrom, lean);
      leanFromQ.copy(camera.quaternion);
      camera.lookAt(leanAt);
      leanToQ.copy(camera.quaternion);
      camera.quaternion.slerpQuaternions(leanFromQ, leanToQ, lean);
    }
  }
  houses.watch(level !== hallLevel || walk || street ? 'away' : using === 'board' || Math.hypot(player.x - PROPS.board.x, player.z - PROPS.board.z) < 3.2 ? 'near' : 'hall');
  for (const name of Object.keys(plates) as PropName[]) plates[name].update(dt, time);
  const nearer = !using && !leanIn && (dressingShot(dt) || shopShot(dt) || pastimes.shot(propShot.from, propShot.at));
  usingView = lerp(usingView, using || nearer ? 1 : 0, damp(4, dt));
  if (usingView > 0.002 && !walk && !street) {
    const k = ease(usingView);
    fromPos.copy(camera.position); fromQ.copy(camera.quaternion);
    camera.position.copy(propShot.from); camera.lookAt(propShot.at); toQ.copy(camera.quaternion);
    camera.position.lerpVectors(fromPos, propShot.from, k);
    camera.quaternion.slerpQuaternions(fromQ, toQ, k);
  }

  const close = walk || street ? 1 : lerp(1, pastimes.zoom, ease(usingView));
  if (camera.zoom !== close) { camera.zoom = close; camera.updateProjectionMatrix(); }

  const bare = lean > 0.93 && showLevel > 0.5 && !street;
  if (bare !== wasBare) {
    wasBare = bare;
    room.group.visible = !bare;
    screen.setBare(bare);
    post.setGlow(!bare);
  }
  theatre.classList.toggle('on', bare && !reel);
  stage.setFront(bare && reel !== null);
  if (leanIn && reel && input.locked) freeMouse();
  const awake = strip.awake(performance.now()), out = reel !== null && inRoom && (shareBox.open || (leanIn && awake && state.current === 'room'));
  hud.setRunning(out);
  document.body.classList.toggle('watching-idle', bare && reel !== null && !awake && !shareBox.open);
  shareBox.setAside(bare && reel !== null);
  boxRoom = lerp(boxRoom, bare && reel ? shareBox.room : 0, damp(10, dt));
  stripRoom = lerp(stripRoom, out ? strip.height : 0, damp(10, dt));
  if (reel && performance.now() - drawnAt > 200) {
    drawnAt = performance.now();
    strip.update({ reel, at: cinema.at, here: cinema.here, mine: cinema.mine, gives: cinema.may('give'), people: session.online && taken.size > 1 ? [...taken].sort((a, b) => a - b).map((i) => ({ i, name: i === session.me ? 'You' : nameOf(i) })) : [], holder: cinema.holder, subtitles: cinema.words, shift: cinema.shift, height: settings.height }, leanIn);
  } else if (!reel) strip.update(null, false);
  if (shareBox.open) shareBox.update(reel, cinema.next, cinema.may('stop'), (c) => session.me === c.by || !session.online || session.isHost, nameOf, (c) => { const f = films.get(c.id)?.film; return f?.state === 'sending' ? `${f.percent}% sent, keep this page open` : ''; });
  if (bare && reel) {
    for (const p of players) p.character.group.visible = false;
    stage.fit(innerWidth - boxRoom, innerHeight - stripRoom);
  } else if (bare) {
    for (const p of players) p.character.group.visible = false;
    const media = screen.media();
    if (media.parentElement !== theatre) theatre.replaceChildren(media);
  }

  for (const p of players) {
    p.character.setDistance(camera.position.distanceTo(p.character.group.position));
    p.character.setOwnEyes(p === player && (walk ? walk.ownEyes : !street) && !dressing && !counter.on && (pastimes.eyes || counter.open || camera.position.distanceTo(player.eyes(focus)) < NEAR_EYES), !pastimes.bodiless);
  }

  if (testCamera) {
    camera.position.set(...testCamera.from);
    camera.lookAt(...testCamera.at);
  }

  const idle = state.current === 'room' && !leanIn && !shareBox.open && !dressing && !counter.open && !tuning && !using && !pastimes.busy;
  const seat = idle ? player.seatInReach() : null;
  hud.setSeated(player.seat !== null);
  hud.setShow(showOn, share.own && share.active, reel !== null);
  hud.setWatching(lean > 0.5);
  const propHere = idle ? atProp() : null, pastime = idle ? pastimes.prompt(seat) : null;
  const atStep = street && !walk;
  hud.arrival.show(atStep);
  if (atStep) hud.arrival.place(camera, { line: STREET.nameLine, sign: { offered: STREET.signDoors, signed: STREET.signLine }, knob: STREET.knob, guest: { x: PORCH.x, y: 0, z: PORCH.z, height: player.character.height } });
  if (propHere) hud.setPrompt(PROP_PROMPTS[propHere], hall.faces[propHere].getWorldPosition(seatAt), camera);
  else if (idle && atDoor()) hud.setPrompt('Leave', seatAt.set(0.33, 1.05, INNER - 0.05), camera);
  else if (idle && !finished && level === hallLevel && atStairs(player.x, player.z)) hud.setPrompt('The cinema opens in a moment', seatAt.set(player.x, 1.4, player.z + 1), camera);
  else if (idle && atMirror()) hud.setPrompt('Change guest or clothes', seatAt.set(MIRROR.x + 0.15, 1.25, MIRROR.z), camera);
  else if (idle && atShop()) hud.setPrompt('See what the spider sells', seatAt.set(SHOP.top.x, SHOP.top.y, SHOP.top.z), camera);
  else if (idle && atGramophone()) hud.setPrompt(music ? 'Change channel' : 'Turn on the gramophone', seatAt.set(gramophoneAt.x + Math.sin(gramophoneAt.yaw) * 0.25, UP + 0.98, gramophoneAt.z + Math.cos(gramophoneAt.yaw) * 0.25), camera);
  else if (pastime) hud.setPrompt(pastime.text, pastime.at, camera);
  else if (seat) hud.setPrompt(pastimes.sitting(seat), seatAt.set(seat.x, player.floor + seat.y + 0.55, seat.z), camera);
  else hud.setPrompt(null, null, camera);
  pastimes.place3d(camera, dt);
  outfitter.hold(camera, dt, dressing !== null);
  shopTime(dt, time);
  camera.updateMatrixWorld();
  listen(time);
  hall.show((indoors > 0.001 || doorOpen > 0.001) && groundInView());
  talkers.update(session.online ? players.filter((p) => p === player || p.present).map((p) => (p === player
    ? { i: players.indexOf(p), name: `${nameOf(players.indexOf(p))} (you)`, level: voice.myLevel(), character: null, visible: false }
    : { i: players.indexOf(p), name: nameOf(players.indexOf(p)), level: voice.level(players.indexOf(p)), character: p.character, visible: p.character.group.visible })) : [], camera, performance.now());

  if (reel && !wasBare) stage.place(bigScreen, camera, innerWidth, innerHeight);
  gpu.active = readout;
  gpu.collect();
  if (!wasBare) {
    const mirrored = indoors > 0.01 && upstairs < 0.99 && mirrorInSight(p);
    hall.mirror.setActive(mirrored, camera);
    if (players.some(({ character: c }) => c.group.visible && c.group.position.y + c.height > UP)) lights.castShadows();
    const back = finished ? null : putAway(notYet()), unhide = doorways.hide(p, mirrored ? { eye: reflectedEye(p), room: HALLWAY } : null);
    const render = (): void => post.render(1 - 0.5 * lean, fade);
    if (meanwhile) {
      if (lateShadows && !meanwhile.busy) lights.castShadows();
      meanwhile.during(lifted ? 'things' : 'everything', render);
      lateShadows = meanwhile.busy;
    } else render();
    unhide();
    back?.();
  }
  if (readout) {
    const i = renderer.info;
    hud.setReadout(`${engine.frameMs.toFixed(1)} ms  ${(1000 / engine.frameMs).toFixed(0)} fps\n${i.render.drawCalls} calls  ${(i.render.triangles / 1000).toFixed(0)}k tris\n${renderer.domElement.width}x${renderer.domElement.height}\n${gpuName(renderer)}\n${gpu.report()}`);
  } else hud.setReadout(null);
};

const darkAbove = new Mesh(new PlaneGeometry(WELL.x1 - WELL.x0 + 0.4, WELL.z1 - WELL.z0 + 0.4), new MeshBasicMaterial({ color: 0x070404 }));
darkAbove.position.set((WELL.x0 + WELL.x1) / 2, HALL.height + 0.02, (WELL.z0 + WELL.z1) / 2);
darkAbove.rotation.x = Math.PI / 2;
scene.add(darkAbove);
const backstage = scene.children.filter((o) => ![outside.group, door.object, hall.group, room.group, ...players.map((p) => p.character.group)].includes(o as never));
const HANDFUL = 40;
const IN_HAND = 2;
const EVERYTHING = Number.MAX_SAFE_INTEGER;
const alive = (o: Object3D): boolean => o.userData.drawsAScene === true;
const tank = hall.games.tank.object;
const withoutTank = (some: () => () => void) => (): (() => void) => { const rest = some(), back = putAway([tank]); return () => { back(); rest(); }; };
const warmUp = (roots: Object3D[], size = preparesAll ? 3 * HANDFUL : HANDFUL): (() => boolean | void)[] => {
  const draw = (level: number, some: () => () => void): void => {
    const hide = reveal([scene]), rest = some();
    room.lamps.forEach((l) => l.setLevel(houseLight(level)));
    dimmer.value = houseLight(level);
    screen.update(0, level);
    room.projector.run(level, 0);
    hall.mirror.setActive(!open, camera);
    if (level > 0) lights.castShadows();
    rehearse();
    screen.update(0, 0);
    room.projector.run(0, 0);
    rest(); hide();
  };
  const steps = [
    ...handfuls(scene, size, alive, roots).map((some) => () => draw(0, open ? some : withoutTank(some))),
    ...(open ? byShadow(scene, roots).map((some) => () => draw(0.5, some)) : []),
  ];
  return paced(steps.map((step) => () => { if (meanwhile?.busy) return false; step(); return !meanwhile?.busy; }), cardDone, open ? 1 : IN_HAND);
};

const HOPELESS = 500;
const tryOut = (): (() => boolean) => {
  const times: number[] = [];
  let drawn = 0, asked = false, began = 0, since = 0, blank = 0;
  return () => {
    if (!gpu.available) { afford = 0; resize(); return true; }
    began ||= performance.now();
    const waited = performance.now() - began, hopeless = blank >= 3 || (asked && performance.now() - since > (drawn > 1 ? 1 : 3) * HOPELESS), pixels = renderer.domElement.width * renderer.domElement.height;
    if (times.length >= 8 || (times.length >= 3 && waited > 1000) || waited > 4000 || hopeless) {
      afford = times.length ? affordable(pixels, middle(times)) : 0;
      if (sharpness(innerWidth, innerHeight, devicePixelRatio, afford) !== renderer.getPixelRatio()) resize();
      loaded.trial = middle(times) ?? 0;
      return true;
    }
    if (asked || meanwhile?.busy) return false;
    const hide = reveal([scene]), rest = withoutTank(handfuls(scene, EVERYTHING, alive, downstairsParts())[0])();
    fromPos.copy(camera.position); fromQ.copy(camera.quaternion);
    camera.position.set(1, 1.7, 3.2);
    camera.lookAt(-0.5, 1.2, -4);
    camera.updateMatrixWorld();
    lights.castShadows();
    rehearse();
    rest(); hide();
    camera.position.copy(fromPos); camera.quaternion.copy(fromQ); camera.updateMatrixWorld();
    drawn++;
    asked = true;
    since = performance.now();
    const from = drawn;
    renderer.resolveTimestampsAsync('render').then((ms) => { asked = false; if (from > 2) { if (ms) times.push(ms); else blank++; } }, () => { asked = false; });
    return false;
  };
};

const MOMENT = 5;
const uploadAll = async (roots: Object3D[]): Promise<void> => {
  const textures = texturesIn(roots);
  await painted(textures);
  await chores.add([() => !stillBlank(), () => { for (const from = performance.now(); textures.length && performance.now() - from < MOMENT;) renderer.initTexture(textures.pop()!); return !textures.length; }]);
};
const quiet = async (): Promise<void> => { while (walk) await nextFrame(); };
const INSIDE_AT_ONCE = 6;
const prepareGently = (roots: Object3D[], mirror?: MirrorProp): Promise<void> => bySurface(scene, roots, async (some) => {
  await quiet();
  hall.mirror.setActive(false, camera);
  await prepareShaders(roots, mirror, some);
  await nextFrame();
}, () => (open ? INSIDE_AT_ONCE : EVERYTHING), alive);
const SURFACES = 110;
const upstairsParts = [room.group, screen.object];
const downstairsParts = (): Object3D[] => [...backstage.filter((o) => o !== screen.object), outside.group, door.object, hall.group, player.character.group];
const makeHall = async (): Promise<void> => {
  if (validCode(roomParam)) callGuests();
  const lit = await indoorsLater[0];
  await lightUp(lit);
  await streetReady;
  progress(0.5, 'Lighting the lamps');
  doorways.learn([hall.group]);
  await uploadAll(downstairsParts());
  progress(0.55, 'Polishing the glass');
  if (meanwhile) meanwhile.onMade = (made, asked) => progress(0.55 + 0.35 * made / Math.max(asked, SURFACES), 'Polishing the glass');
  await prepareGently(downstairsParts(), hall.mirror);
  if (meanwhile) meanwhile.onMade = null;
  mark('hallReady');
  progress(0.9, 'Lighting the porch');
  await chores.add(warmUp(downstairsParts()));
  await cardDone();
  mark('drawn');
  await chores.add([tryOut()]);
  await cardDone();
  mark('warm');
  if (validCode(roomParam)) await gathered;
};
const makeUpstairs = async (): Promise<void> => {
  callGuests();
  await quiet();
  await chores.add(warmUp([tank], 2));
  tankReady = true;
  await gathered;
  for (const p of players) if (p !== player && !p.present) p.character.leaveCard();
  const lit = await indoorsLater[1];
  builder.close();
  await quiet();
  await lightUp(lit);
  await nextFrame();
  await quiet();
  standIns?.();
  doorways.learn([hall.group, room.group]);
  mark('indoors');
  const others = players.filter((p) => p !== player).map((p) => p.character.group), rest = [...upstairsParts, ...others];
  await uploadAll([scene]);
  mark('uploaded');
  await prepareGently(upstairsParts);
  mark('rooms');
  await prepareGently(others, hall.mirror);
  mark('shaders');
  await chores.add(warmUp([...rest, player.character.group]));
  mark('warmed');
  await cardDone();
  post.endRehearsals();
};
const openHouse = async (): Promise<void> => {
  try { await makeHall(); } catch (e) { console.error('The door opens without everything prepared', e); }
  open = true;
  loaded.open = Math.round(performance.now() - started);
  console.info('Door unlocked (ms):', loaded.open);
  await openCurtain();
  try { await makeUpstairs(); } catch (e) { console.error('The cinema opens without everything prepared', e); }
  finished = true;
  openStairs();
  scene.remove(darkAbove);
  darkAbove.geometry.dispose();
  loaded.finished = Math.round(performance.now() - started);
  console.info('Loaded (ms):', loaded);
  window.setTimeout(() => void fillShop(), 2000);
};

mark('busy');
void openHouse();
const whenIdle = window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 1500));
countVisit(() => {
  if (!account.known) return null;
  const inside = state.current !== 'title', joined = session.online && session.me >= 0, upstairs = inside && level === roomLevel, kind = cinema.reel?.clip.kind, held = player.hold?.what;
  const doing: Record<Doing, boolean> = {
    house: inside, room: inside && joined, video: upstairs && (kind === 'film' || kind === 'link'), youtube: upstairs && kind === 'youtube', share: upstairs && share.active, channels: inside && tuning,
    mic: joined && voice.micOn, piano: held === 'piano', cards: pastimes.atCards, drinks: held === 'glass' || held === 'mix' || held === 'order', food: held === 'snack', books: held === 'book',
  };
  return { room: joined ? session.room : '', doing: (Object.keys(doing) as Doing[]).filter((what) => doing[what]), here: document.visibilityState === 'visible' || joined, who: account.standing.user?.id ?? '', pass: account.standing.visit };
});
setInterval(() => { if (document.hidden) pastimes.hush(1); }, 1000);
setInterval(() => void purse.glance(session.online && session.me >= 0 && session.isPublic ? session.code : ''), 5000);
const fillShop = async (): Promise<void> => {
  const sewing = new Builder(1);
  const make = async (what: StockName, cell: number): Promise<BuiltCharacter> => {
    const built = await sewing.stock(what, cell);
    while (walk) await new Promise((r) => setTimeout(r, 200));
    return built;
  };
  const prepare = (newcomer: Object3D): Promise<void> => prepareGently([newcomer], hall.mirror);
  try { await staff.fill(make, prepare, nextFrame); await stock.fill(make, prepare, nextFrame); } catch (e) { console.warn('The shop is not stocked', e); } finally { sewing.close(); }
};
whenIdle(() => { warm(); sounds.fetch(); void loadPeer().catch(() => {}); });

Object.assign(window, {
  game: {
    loaded, get open() { return open; }, get finished() { return finished; }, state, players, get player() { return player; }, view, camera, renderer, room, guest, engine, settings, get post() { return post; }, scene, doorways, sounds,
    setLayout: (l: Layout) => { settings.layout = l; saveSettings(settings); useLayout(l); },
    setShow: (on: boolean) => (showOn = on), share, screen, session, voice, talkers, hud, tube, cinema, strip, shareBox, feedbackBox, plates, door, outside, lights, hall,
    get using() { return using; },
    get tuning() { return tuning; }, enterShop: () => enterShop(),
    get music() { return music; },
    toGramophone: () => { player.standAt(HORN_NEAR.x, HORN_NEAR.z, gramophoneAt.yaw + Math.PI); view.yaw = gramophoneAt.yaw; },
    pastimes, counter, purse, stock, staff,
    use: (name: PropName) => startUsing(name),
    setLean: (on: boolean) => (leanIn = on),
    enter: () => stepInside(),
    get walk() { return walk; },
    get level() { return level === hallLevel ? 'hall' : level === roomLevel ? 'cinema' : 'stairs'; },
    leave: () => leaveHouse(),
    bench: async (n = 30) => {
      frame(1 / 60, engine.time);
      await cardDone();
      const start = performance.now();
      for (let i = 0; i < n; i++) frame(1 / 60, engine.time + i / 60);
      await cardDone();
      return (performance.now() - start) / n;
    },
    shot: (from: [number, number, number] | null, at: [number, number, number] = [0, 1, 0]) => (testCamera = from ? { from, at } : null),
  },
});
