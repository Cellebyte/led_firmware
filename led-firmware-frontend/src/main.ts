
import { createApp } from 'vue';
import { createBootstrap } from 'bootstrap-vue-next';
import { createPinia } from 'pinia';

import 'bootstrap-vue-next/dist/bootstrap-vue-next.css';
import '@/assets/styles/custom.scss';

import { library } from '@fortawesome/fontawesome-svg-core';
import {
  faBowlingBall, faBurst, faDroplet, faHourglassHalf, faPlus, faPowerOff, faTrash, faWandMagicSparkles,
} from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome';
import routerFactory from '@/router';
import App from '@/App.vue';
import fetchConfig from '@/config';
import storeFactory from '@/store';
import apiFactory from '@/ledFirmwareFrontend';


fetchConfig().then((config) => {
  // Icons
  library.add(
    faBowlingBall, faBurst, faDroplet, faHourglassHalf, faPlus, faPowerOff, faTrash, faWandMagicSparkles,
  );

  const api = apiFactory(config);
  const router = routerFactory(config);
  const pinia = createPinia();
  const app = createApp(App);

  app.component('fai', FontAwesomeIcon);
  app.use(createBootstrap());
  app.use(pinia);
  app.use(router);
  storeFactory(pinia, api);
  app.mount('#app');
});
