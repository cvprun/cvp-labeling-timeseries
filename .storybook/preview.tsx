import i18n from 'i18next';
import {initReactI18next} from 'react-i18next';

import type {Preview} from '@storybook/react-vite';

import '@cvprun/labeling-timeseries/style.css';

void i18n.use(initReactI18next).init({
  resources: {},
  lng: 'ko',
  fallbackLng: 'en',
  supportedLngs: ['ko', 'en'],
  interpolation: {escapeValue: false},
});

const preview: Preview = {
  globalTypes: {
    locale: {
      description: '언어',
      toolbar: {
        title: 'Language',
        icon: 'globe',
        items: [
          {value: 'ko', title: '한국어'},
          {value: 'en', title: 'English'},
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: {locale: 'ko'},
  parameters: {
    layout: 'padded',
    controls: {matchers: {color: /(background|color)$/i, date: /Date$/i}},
  },
  beforeEach: async ({globals}) => {
    await i18n.changeLanguage(globals.locale as string);
  },
};

export default preview;
