// @vitest-environment jsdom
import {
  afterEach, beforeEach, describe, expect, it, vi,
} from 'vitest';
import LedControl from '@/views/LedControl.vue';
import { mountWithMock } from './helpers';

const swatch = (slot: number) => `.swatch[aria-label="Colour ${slot}"]`;

describe('LedControl', () => {
  let page: ReturnType<typeof mountWithMock>;

  beforeEach(() => {
    page = mountWithMock(LedControl);
  });

  afterEach(() => page.unmount());

  const handles = (amount: number) => vi.waitFor(
    () => expect(page.root.querySelectorAll('.IroWheel .IroHandle')).toHaveLength(amount),
  );
  const click = async (selector: string) => (await page.find(selector)).click();

  it('shows the wheel and an error while the device is unreachable and recovers on reload', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { respond } = page.backend;
    page.backend.respond = () => { throw new TypeError('Failed to fetch'); };
    page.mount();
    await page.find('.IroWheel');
    await page.shows('The device is not reachable.');
    page.backend.respond = respond;
    await click('.alert button');
    await handles(3);
    await vi.waitFor(() => expect(page.root.textContent).not.toContain('not reachable'));
    expect(page.warnings).toEqual([]);
  });

  it('does not call a palette empty before its colours are loaded', async () => {
    const { respond } = page.backend;
    page.backend.respond = (method, url, body) => (
      url.endsWith('/palettes/1/') ? { status: 500, body: { error: 'Internal Server Error' } } : respond(method, url, body)
    );
    page.mount();
    await page.shows('Internal Server Error');
    await page.find('.tab');
    expect(page.root.textContent).not.toContain('This palette is empty');
    expect(page.root.querySelector('.swatches')).toBeNull();
  });

  it('starts the selected animation, highlights it and shows its options', async () => {
    page.mount();
    await page.shows('Animation: normal');
    await click('.animation:nth-child(2)');
    await page.find('#length');
    expect(page.changes()).toEqual([{ method: 'PUT', url: '/api/v1/animation/', body: { animation: 'snake' } }]);
    expect(page.root.querySelector('.animation[aria-pressed=true]')!.textContent).toContain('Snake');
    expect(page.root.querySelector('.tab small')!.textContent).toBe('in use');
  });

  it('shows the time left of the hourglass and starts it over', async () => {
    page.mount();
    await click('.animation:nth-child(5)');
    await page.shows('5:00');
    const inputs = await vi.waitFor(() => {
      const found = page.root.querySelectorAll<HTMLInputElement>('input[aria-label=Minutes], input[aria-label=Seconds]');
      expect(Array.from(found, input => input.value)).toEqual(['5', '0']);
      return found;
    });
    inputs[0].value = '0';
    inputs[0].dispatchEvent(new Event('input'));
    inputs[1].value = '45';
    inputs[1].dispatchEvent(new Event('input'));
    await vi.waitFor(() => expect(page.root.querySelector<HTMLButtonElement>('[type=submit]')!.disabled).toBe(false));
    page.root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await page.shows('0:45');
    await click('[role=timer] ~ button');
    await vi.waitFor(() => expect(page.changes().map(({ body }) => body)).toEqual([
      { animation: 'hourglass' }, { duration: 45 }, { animation: 'hourglass' },
    ]));
    expect(page.warnings).toEqual([]);
  });

  it('switches the particle effect at once and keeps other changes', async () => {
    page.mount();
    await click('.animation:nth-child(6)');
    const speed = await page.find<HTMLInputElement>('#speed');
    speed.value = '80';
    speed.dispatchEvent(new Event('input'));
    await page.shows('Speed: 80 %');
    expect(page.root.textContent).toContain('Ground');
    await click('[aria-label=Effect] button:nth-child(3)');
    await vi.waitFor(() => expect(page.root.querySelector('[aria-label=Effect] [aria-pressed=true]')!.textContent).toContain('Sparkler'));
    expect(page.root.textContent).not.toContain('Ground');
    page.root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await page.shows('Saved.');
    expect(page.changes().map(({ body }) => body)).toEqual([
      { animation: 'particles' }, { effect: 'sparkler' }, { speed: 80 },
    ]);
  });

  it('removes the selected colour and selects its neighbour', async () => {
    page.mount();
    await handles(3);
    await click(swatch(2));
    await vi.waitFor(() => expect(page.root.querySelector(`${swatch(2)}.active`)).not.toBeNull());
    await click('.card .btn-outline-danger');
    await handles(2);
    expect(page.changes()[0]).toMatchObject({ method: 'DELETE', url: '/api/v1/palettes/1/colours/2/' });
    await page.find(`${swatch(1)}.active`);
  });

  it('shows the hex code of the selected colour', async () => {
    page.mount();
    await handles(3);
    const code = await page.find<HTMLInputElement>('[aria-label="Hex code"]');
    expect(code.value).toBe('#800080');
    await click(swatch(2));
    await vi.waitFor(() => expect(code.value).toBe('#ff5a17'));
  });

  it('saves a hex colour for the selected slot and updates the picker', async () => {
    page.mount();
    await handles(3);
    await click(swatch(2));
    const code = await page.find<HTMLInputElement>('[aria-label="Hex code"]');
    await vi.waitFor(() => expect(code.value).toBe('#ff5a17'));
    code.value = '12AB34';
    code.dispatchEvent(new Event('input'));
    code.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(page.changes()).toEqual([{
      method: 'POST', url: '/api/v1/palettes/1/colours/2/', body: { red: 18, green: 171, blue: 52 },
    }]));
    await click(swatch(1));
    await click(swatch(2));
    await vi.waitFor(() => expect(code.value).toBe('#12ab34'));
  });

  it('rejects invalid hex values and accepts shorthand on Enter', async () => {
    page.mount();
    await handles(3);
    const code = await page.find<HTMLInputElement>('[aria-label="Hex code"]');
    code.value = '#12xz';
    code.dispatchEvent(new Event('input'));
    code.dispatchEvent(new Event('change'));
    await page.shows('Enter a 3- or 6-digit hex colour');
    expect(code.getAttribute('aria-invalid')).toBe('true');
    expect(page.changes()).toEqual([]);
    code.value = '#abc';
    code.dispatchEvent(new Event('input'));
    code.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await vi.waitFor(() => expect(page.changes()).toEqual([{
      method: 'POST', url: '/api/v1/palettes/1/colours/1/', body: { red: 170, green: 187, blue: 204 },
    }]));
    expect(code.value).toBe('#aabbcc');
  });

  it('restores the hex colour when the device rejects it', async () => {
    page.mount();
    await handles(3);
    const code = await page.find<HTMLInputElement>('[aria-label="Hex code"]');
    page.backend.respond = () => ({ status: 400, body: { error: 'Rejected by the device', code: 400 } });
    code.value = '#123456';
    code.dispatchEvent(new Event('input'));
    code.dispatchEvent(new Event('change'));
    await page.shows('Rejected by the device');
    await vi.waitFor(() => expect(code.value).toBe('#800080'));
  });

  it('stops adding and removing at the limits of the palette', async () => {
    page.mount();
    await click('.tab:nth-child(4)');
    await handles(1);
    expect((await page.find<HTMLButtonElement>('.card .btn-outline-danger')).disabled).toBe(true);
    for (let amount = 2; amount <= 7; amount += 1) {
      await click('.swatch.add');
      await page.shows(`${amount} of 7 colours`);
    }
    expect(page.root.querySelector('.swatch.add')).toBeNull();
    await page.find(`${swatch(7)}.active`);
    expect(localStorage.getItem('led_firmware_frontend_activePalette')).toBe('4');
  });

  it('shows the reason when the device rejects a change', async () => {
    page.mount();
    await handles(3);
    page.backend.respond = () => ({ status: 400, body: { error: 'Rejected by the device', code: 400 } });
    await click('.swatch.add');
    await page.shows('Rejected by the device');
    await handles(3);
  });
});
