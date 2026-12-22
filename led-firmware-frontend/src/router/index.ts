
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
      // {
      //   path: '/cidrs',
      //   name: 'CIDR',
      //   component: () => import(/* webpackChunkName: "cidrs" */ './views/CIDRs.vue'),
      // },
      // {
      //   path: '/pools',
      //   name: 'Pool',
      //   component: () => import(/* webpackChunkName: "pools" */ './views/Pools.vue'),
      // },
      // {
      //   path: '/tokens',
      //   name: 'Token',
      //   component: () => import(/* webpackChunkName: "tokens" */ './views/Token.vue'),
      // },
      // {
      //   path: '/profile',
      //   name: 'Profile',
      //   component: () => import(/* webpackChunkName: "cidrs" */ './views/Profile.vue'),
      // },
      {
        path: '/animation',
        redirect: '/',
      },
    ],
  });
  return router;
}
