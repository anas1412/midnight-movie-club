import { createServer } from 'vite';
import { openBrowser, sleep, talkTo } from './browser.mjs';

const offScreen = () => {
  const ask = GPUAdapter.prototype.requestDevice, setups = new WeakMap();
  GPUAdapter.prototype.requestDevice = async function (wish) {
    const device = await ask.call(this, wish);
    device.addEventListener('uncapturederror', (e) => console.error(`WebGPU refused: ${e.error.message}`));
    return device;
  };
  GPUCanvasContext.prototype.configure = function (setup) { setups.set(this, { setup }); };
  GPUCanvasContext.prototype.getCurrentTexture = function () {
    const mine = setups.get(this), { width, height } = this.canvas;
    if (mine.texture?.width !== width || mine.texture?.height !== height) mine.texture = mine.setup.device.createTexture({ size: [width, height], format: mine.setup.format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC | GPUTextureUsage.TEXTURE_BINDING });
    return mine.texture;
  };
};

const site = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
await site.listen();
const browser = await openBrowser(['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader']);
const refused = new Set();
let loaded = false, without = false;
const send = await talkTo((await browser.tabs())[0], (m) => {
  if (m.method !== 'Runtime.consoleAPICalled') return;
  const said = m.params.args.map((a) => a.value ?? a.description).join(' ');
  if (said.startsWith('Loaded')) loaded = true;
  if (/WebGPU is not available/.test(said)) without = true;
  if (/pipeline creation failed|WebGPU refused|Error while parsing WGSL/i.test(said)) refused.add(said.slice(0, 700));
});
await send('Runtime.enable'); await send('Page.enable');
await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${offScreen})()` });
await send('Page.navigate', { url: `http://127.0.0.1:${site.httpServer.address().port}/` });
for (const from = Date.now(); !loaded && Date.now() - from < 240_000;) await sleep(250);
await sleep(3000);
const say = without ? 'SKIPPED this browser has no WebGPU, so nothing was checked' : refused.size ? `FAIL a graphics card would leave these out:\n${[...refused].join('\n\n')}` : loaded ? 'ok   a graphics card with the smallest limits draws everything in the house' : 'FAIL the house never finished loading';
console.log(say);
await browser.close(send);
process.exit(say.startsWith('FAIL') ? 1 : 0);
