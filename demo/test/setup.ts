import '@testing-library/jest-dom/vitest';
import {cleanup, configure} from '@testing-library/react';
import {afterEach, beforeAll} from 'vitest';

import {i18n} from '~/i18n';

configure({asyncUtilTimeout: 10_000});

beforeAll(async () => {
  await i18n.changeLanguage('ko');
});

afterEach(() => {
  cleanup();
});
