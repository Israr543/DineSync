import next from 'eslint-config-next/core-web-vitals'
import ts from 'eslint-config-next/typescript'
export default [
  ...next,
  ...ts,
  {
    rules: {
      '@next/next/no-img-element': 'off',
      'react-hooks/set-state-in-effect': 'off',
      'react/no-unescaped-entities': 'off',
      'react-hooks/purity': 'off',
    },
  },
  { ignores: ['.next/**', 'tmp/**', 'next-env.d.ts'] },
]
