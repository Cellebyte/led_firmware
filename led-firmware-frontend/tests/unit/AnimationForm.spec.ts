// @vitest-environment jsdom
import { h, nextTick, ref } from 'vue';
import {
  afterEach, beforeEach, describe, expect, it, vi,
} from 'vitest';
import AnimationForm from '@/components/AnimationForm.vue';
import { useColourPalettesStore } from '@/store/modules/ColourPalettes';
import { Animation } from '@/types/api';
import { mountWithMock } from './helpers';

describe('AnimationForm', () => {
  const animation = ref(Animation.Snake);
  let page: ReturnType<typeof mountWithMock>;

  beforeEach(async () => {
    animation.value = Animation.Snake;
    page = mountWithMock(() => h(AnimationForm, { animation: animation.value }));
    await useColourPalettesStore(page.pinia).FETCH_ALL_PALETTES();
    page.mount();
  });

  afterEach(() => page.unmount());

  const updates = () => page.changes().map(({ body }) => body);
  const submit = () => page.root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));

  async function enter(selector: string, value: string) {
    const input = await page.find<HTMLInputElement>(selector);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('change'));
    await nextTick();
  }

  it('loads the options of the selected animation and saves only the changes', async () => {
    expect((await page.find<HTMLInputElement>('#length')).value).toBe('30');
    expect(page.root.querySelector<HTMLButtonElement>('[type=submit]')!.disabled).toBe(true);
    await enter('#length', '12');
    submit();
    await page.shows('Saved.');
    expect(updates()).toEqual([{ length: 12 }]);

    animation.value = Animation.Rainbow;
    expect((await page.find<HTMLInputElement>('#period')).value).toBe('5');
    expect(page.root.querySelector('#length')).toBeNull();
  });

  it('keeps the input and shows the reason when the backend rejects it', async () => {
    await enter('#length', '416');
    submit();
    await page.shows('Snake length `416` not in 1 - 415');
    expect((await page.find<HTMLInputElement>('#length')).value).toBe('416');
  });

  const swatches = () => Array.from(page.root.querySelectorAll<HTMLElement>('.swatch'));
  const selected = () => swatches().map(swatch => swatch.getAttribute('aria-pressed') === 'true');

  it('toggles colours but keeps at least one', async () => {
    await vi.waitFor(() => expect(selected()).toEqual([true, false, false]));
    swatches()[2].click();
    await nextTick();
    expect(selected()).toEqual([true, false, true]);
    swatches()[0].click();
    swatches()[2].click();
    await nextTick();
    expect(selected()).toEqual([false, false, true]);
    submit();
    await page.shows('Saved.');
    expect(updates()).toEqual([{ colour_selectors: [3] }]);
  });

  it('selects one colour only for the normal animation', async () => {
    await page.shows('Cycle through the colours');
    animation.value = Animation.Normal;
    await vi.waitFor(() => expect(page.root.querySelector('#length')).toBeNull());
    await vi.waitFor(() => expect(selected()).toEqual([true, false, false]));
    swatches()[1].click();
    await nextTick();
    expect(selected()).toEqual([false, true, false]);
    expect(page.root.textContent).not.toContain('Cycle through the colours');
  });

  it('selects colours which exist when the palette is changed', async () => {
    await vi.waitFor(() => expect(swatches()).toHaveLength(3));
    swatches()[2].click();
    swatches()[0].click();
    const palette = await page.find('.tab:nth-child(3)');
    expect(palette.querySelectorAll('.preview span')).toHaveLength(2);
    palette.click();
    await vi.waitFor(() => expect(selected()).toEqual([true, false]));
    submit();
    await page.shows('Saved.');
    expect(updates()).toEqual([{ palette_selector: 3 }]);
  });

  it('either shows all colours of the snake at once or cycles through them', async () => {
    const click = (text: string) => Array.from(page.root.querySelectorAll('label'))
      .find(label => label.textContent!.includes(text))!.click();
    await page.shows('Cycle through the colours: off');
    click('Cycle through the colours');
    await page.shows('Cycle through the colours: on');
    click('All colours at once');
    await page.shows('All colours at once: on');
    await page.shows('Cycle through the colours: off');
    submit();
    await page.shows('Saved.');
    click('Cycle through the colours');
    await page.shows('Cycle through the colours: on');
    await page.shows('All colours at once: off');
    submit();
    await vi.waitFor(() => expect(updates()).toEqual([
      { all_colours: true }, { all_colours: false, change_colour: true },
    ]));
  });

  it('warns when the device accepts an update without applying it', async () => {
    const { respond } = page.backend;
    await enter('#steps', '4');
    page.backend.respond = (method, url, body) => (method === 'PUT' ? respond('GET', url, '') : respond(method, url, body));
    submit();
    await page.shows('The device did not apply: steps');
  });
});
