import { defineStore } from 'pinia';
import {
  Api, ColourPalette, ColourPalettes as APIColourPalettes, RGB,
} from '@/types/api';
import { ColourPaletteDict } from '@/types/store';

export const useColourPalettesStore = defineStore('ColourPalettes', {
  state: () => ({
    api: null as Api<unknown> | null,
    activePalette: 1,
    availableSlots: 0,
    availablePalettes: [] as number[],
    availablePalettesAmount: 0,
    colourPalettes: {} as ColourPaletteDict,
  }),
  getters: {
    getActivePalette: state => state.activePalette,
    getAvailableSlots: state => state.availableSlots,
    getAvailablePalettes: state => state.availablePalettes,
    getAvailablePalettesAmount: state => state.availablePalettesAmount,
    getColourPalettes: state => state.colourPalettes,
  },
  actions: {
    async FETCH_PALETTES() {
      if (!this.api) return;
      const response = await this.api.palettes.getPalettes();
      if (response.data && response.status === 200) {
        const palettes = response.data as APIColourPalettes;
        this.availableSlots = palettes.slots;
        this.availablePalettes = palettes.colour_palettes;
        this.availablePalettesAmount = palettes.amount;
        if (!palettes.colour_palettes.includes(this.activePalette)) {
          this.activePalette = palettes.colour_palettes[0] ?? 1;
        }
      }
    },
    async FETCH_PALETTE_COLOURS(paletteID: number) {
      if (!this.api) return;
      const response = await this.api.palettes.getPalette(paletteID);
      if (response.data && response.status === 200) {
        this.colourPalettes[paletteID] = response.data;
      }
    },
    // One request at a time, as the device only handles a few connections at once.
    async FETCH_ALL_PALETTES() {
      await this.FETCH_PALETTES();
      for (const id of this.availablePalettes) {
        await this.FETCH_PALETTE_COLOURS(id);
      }
    },
    async POST_PALETTE_COLOUR(value: { paletteID: number, colourID: number, formData: RGB }) {
      if (!this.api) return;
      const response = await this.api.palettes.postColour(value.paletteID, value.colourID, value.formData);
      if (response.status === 201 && response.data) {
        if (!this.colourPalettes[value.paletteID]) this.colourPalettes[value.paletteID] = {} as ColourPalette;
        this.colourPalettes[value.paletteID][value.colourID] = response.data;
      }
    },
    // Returns the slot the colour was stored in.
    async ADD_PALETTE_COLOUR(value: { paletteID: number, formData: RGB }): Promise<number | null> {
      if (!this.api) return null;
      const response = await this.api.palettes.postColours(value.paletteID, value.formData);
      if (response.status === 201 && response.data) {
        const colourID = Number(Object.keys(response.data)[0]);
        if (!this.colourPalettes[value.paletteID]) this.colourPalettes[value.paletteID] = {} as ColourPalette;
        this.colourPalettes[value.paletteID][colourID] = Object.values(response.data)[0] as RGB;
        return colourID;
      }
      return null;
    },
    async DELETE_PALETTE_COLOUR(value: { paletteID: number, colourID: number }) {
      if (!this.api) return;
      const response = await this.api.palettes.deleteColour(value.paletteID, value.colourID);
      if (response.status === 200) {
        delete this.colourPalettes[value.paletteID][value.colourID];
      }
    },
  },
});
