import '@testing-library/jest-dom/vitest';
import {cleanup, configure} from '@testing-library/react';
import {afterEach} from 'vitest';

// `findBy*` · `waitFor` 의 예산. 조건이 참이 되면 바로 끝나므로 결과는 기계 속도와 무관하다.
configure({asyncUtilTimeout: 10_000});

afterEach(() => {
  cleanup();
});
