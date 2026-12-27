import next from 'eslint-config-next/core-web-vitals';
import typescript from 'eslint-config-next/typescript';

const config = [
  { ignores: ['.next/**', 'test-results/**', 'playwright-report/**', 'next-env.d.ts'] },
  ...next,
  ...typescript,
  // Images are generated data URLs, which next/image cannot optimise.
  { rules: { '@next/next/no-img-element': 'off' } },
  { files: ['tests/**'], rules: { 'no-empty-pattern': 'off' } },
];

export default config;
