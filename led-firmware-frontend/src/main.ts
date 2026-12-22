
import { createApp } from 'vue';
import { createBootstrap } from 'bootstrap-vue-next';
import { createI18n } from 'vue-i18n';
import { createPinia } from 'pinia';

import 'bootstrap-vue-next/dist/bootstrap-vue-next.css';
import '@/assets/styles/custom.scss';

import { library } from '@fortawesome/fontawesome-svg-core';
import {
  faPlus, faPowerOff, faTrash,
} from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome';
import routerFactory from '@/router';
import Language from '@/utils/Language';
import App from '@/App.vue';
import fetchConfig from '@/config';
import storeFactory from '@/store';
import apiFactory from '@/ledFirmwareFrontend';


fetchConfig().then((config) => {
  // Icons
  library.add(faPlus, faPowerOff, faTrash);

  const i18n = createI18n({
    legacy: false,
    locale: 'de',
    fallbackLocale: 'de',
  });
  Language.init(i18n.global);

  const api = apiFactory(config);
  const router = routerFactory(config);
  const pinia = createPinia();
  const app = createApp(App);

  app.config.globalProperties.config = config;
  app.component('fai', FontAwesomeIcon);
  app.use(createBootstrap());
  app.use(i18n);
  app.use(pinia);
  app.use(router);
  storeFactory(pinia, api);
  app.mount('#app');
});
