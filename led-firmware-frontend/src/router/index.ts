
import { createRouter, createWebHistory } from 'vue-router';
import { LedFirmwareFrontendConfiguration } from '@/types/config';
import LedControl from '@/views/LedControl.vue';

export default function routerFactory(config: LedFirmwareFrontendConfiguration) {
  const router = createRouter({
    history: createWebHistory(config.baseURL),
    routes: [
      {
        path: '/',
        alias: '/colourwheel',
        name: 'LedControl',
        component: LedControl,
      },
      {
        path: '/animation',
        redirect: '/',
      },
    ],
  });
  return router;
}
