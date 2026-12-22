import type { Composer } from 'vue-i18n';
import LocaleDe from '@/locales/de.json';

export default {
  localeKey: 'led_firmware_frontend_i18nLocale',
  i18n: null as Composer | null,

  init(i18n: Composer) {
    this.i18n = i18n;
    i18n.setLocaleMessage('de', LocaleDe);

    const locale = localStorage.getItem(this.localeKey) || 'de';
    this.changeLocale(locale);
  },

  changeLocale(locale: string) {
    if (this.i18n) this.i18n.locale.value = locale;
    localStorage.setItem(this.localeKey, locale);
  },
};
