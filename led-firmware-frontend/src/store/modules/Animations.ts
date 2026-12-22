import { defineStore } from 'pinia';
import {
  Animation, AnimationObject, Api, PolyAnimation,
} from '@/types/api';
import type { AnimationOptions } from '@/types/components';

export const useAnimationsStore = defineStore('Animations', {
  state: () => ({
    api: null as Api<unknown> | null,
    currentAnimation: null as Animation | null,
    animationOptions: {} as { [animation in Animation]?: AnimationOptions },
  }),
  getters: {
    getActiveAnimation: state => state.currentAnimation,
    getAnimationOptions: state => state.animationOptions,
  },
  actions: {
    async FETCH_ANIMATION() {
      if (!this.api) return;
      const response = await this.api.animation.getAnimation();
      if (response.data && response.status === 200) {
        this.currentAnimation = response.data.animation;
      }
    },
    async FETCH_ANIMATION_OPTIONS(animation: Animation) {
      if (!this.api) return;
      if ([Animation.Breath, Animation.Normal, Animation.Rainbow, Animation.Snake].includes(animation)) {
        const response = await this.api.animation.animationDetail(animation);
        if (response.data && response.status === 200) {
          this.animationOptions[animation] = response.data as AnimationOptions;
        }
      } else {
        this.animationOptions[animation] = {};
      }
    },
    async CHANGE_ANIMATION(animation: Animation) {
      if (!this.api) return;
      const response = await this.api.animation.putAnimation({ animation } as AnimationObject);
      if (response.data && response.status === 201) {
        this.currentAnimation = response.data.animation;
      }
    },
    async UPDATE_ANIMATION_OPTIONS(value: { animation: Animation, animationOptions: AnimationOptions }) {
      if (!this.api) return;
      // openapi.yaml requires the name of the animation in the options, the device does not use it.
      const response = await this.api.animation.animationUpdate(
        value.animation, value.animationOptions as PolyAnimation,
      );
      if (response.data && response.status === 200) {
        this.animationOptions[value.animation] = response.data as AnimationOptions;
      }
    },
  },
});
