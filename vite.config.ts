import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  plugins: [tailwindcss(), vue(), viteSingleFile()],
  // Every component here and in reka-ui is written with the Composition API.
  define: { __VUE_OPTIONS_API__: false, __VUE_PROD_DEVTOOLS__: false },
  // JS stays at safari14. CSS has its own target: lowering it to safari14 rewrites logical properties into
  // :not(:lang(ae,…)) / :lang(ae,…) rule pairs, whose higher specificity breaks the components' states.
  build: { target: 'safari14', cssTarget: ['chrome111', 'safari16.4'] },
});
