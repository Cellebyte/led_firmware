import type {
  BreathAnimation, HourglassAnimation, ParticleAnimation, RainbowAnimation, SnakeAnimation,
} from './api';

// Every option an animation can have, the backend only returns those the animation supports.
export type AnimationOptions = SnakeAnimation & BreathAnimation & RainbowAnimation
  & HourglassAnimation & ParticleAnimation;
