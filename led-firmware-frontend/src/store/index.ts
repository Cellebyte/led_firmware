import type { Pinia } from 'pinia';
import type { Api } from '@/types/api';
import { useAnimationsStore } from '@/store/modules/Animations';
import { useColourPalettesStore } from '@/store/modules/ColourPalettes';

const activePaletteKey = 'led_firmware_frontend_activePalette';

export default function storeFactory(pinia: Pinia, api: Api<unknown>) {
  const animations = useAnimationsStore(pinia);
  const palettes = useColourPalettesStore(pinia);
  animations.api = api;
  palettes.api = api;

  palettes.activePalette = Number(localStorage.getItem(activePaletteKey)) || 1;
  palettes.$subscribe((_mutation, state) => {
    localStorage.setItem(activePaletteKey, String(state.activePalette));
  });
}
