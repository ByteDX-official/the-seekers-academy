import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import globals from 'globals'
export default tseslint.config(
  { ignores:['dist/**','.wrangler/**','docs/**','test-results/**','playwright-report/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { files:['**/*.{js,mjs,ts,tsx}'],languageOptions:{globals:{...globals.browser,...globals.node,...globals.worker}},
    rules:{'no-unused-vars':'off','@typescript-eslint/no-unused-vars':['error',{argsIgnorePattern:'^_'}],'no-console':'off'} },
)
