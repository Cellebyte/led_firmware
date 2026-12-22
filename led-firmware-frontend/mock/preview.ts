/** Shows the LEDs of the mock below the website. Only loaded by `npm run dev:mock`. */
const LED_SIZE = 10;

const panel = document.createElement('details');
panel.open = true;
panel.style.cssText = 'position:fixed;inset:auto 0 0;z-index:1030;padding:.5rem 1rem;color:#fff;background:#16181b';
panel.innerHTML = '<summary>LED strip of the mock</summary><canvas style="display:block;width:100%;margin-top:.5rem"></canvas>';
document.body.append(panel);

const canvas = panel.querySelector('canvas')!;
const context = canvas.getContext('2d')!;
let pixels = new Uint8Array();
let scheduled = false;

function draw() {
  scheduled = false;
  const amount = pixels.length / 3;
  const width = canvas.clientWidth;
  if (amount === 0 || width === 0) return;
  const columns = Math.floor(width / LED_SIZE);
  const size = width / columns;
  const height = Math.ceil(amount / columns) * size;
  const scale = window.devicePixelRatio;
  if (canvas.width !== Math.round(width * scale) || canvas.height !== Math.round(height * scale)) {
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    canvas.style.height = `${height}px`;
  }
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.clearRect(0, 0, width, height);
  for (let led = 0; led < amount; led += 1) {
    const [red, green, blue] = pixels.subarray(led * 3);
    // Even a dim LED has to be brighter than the grey of one which is switched off.
    const [r, g, b] = [red, green, blue].map(channel => 43 + channel * (212 / 255));
    context.fillStyle = `rgb(${r}, ${g}, ${b})`;
    context.beginPath();
    context.arc(((led % columns) + 0.5) * size, (Math.floor(led / columns) + 0.5) * size, size * 0.4, 0, 2 * Math.PI);
    context.fill();
  }
}

function scheduleDraw() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(draw);
}

// Keeps the end of the website reachable above the panel.
new ResizeObserver(() => {
  document.body.style.paddingBottom = `${panel.offsetHeight}px`;
  scheduleDraw();
}).observe(panel);

import.meta.hot?.on('mock:leds', (data: string) => {
  pixels = Uint8Array.from(atob(data), character => character.charCodeAt(0));
  scheduleDraw();
});
