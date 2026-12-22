import terser from '@rollup/plugin-terser';
import { relative } from 'node:path';

export default {
    input: 'src/index.js',
    output: {
        file: 'index.js',
        // SillyTavern loads extension scripts as ES modules. Preserve import.meta.url
        // so template paths cannot depend on an unrelated classic script.
        format: 'es',
        inlineDynamicImports: true,
        globals: {
            '/scripts/world-info.js': 'ST_WorldInfo',
            '/scripts/utils.js': 'ST_Utils'
        }
    },
    external: [
        '/scripts/world-info.js', 
        '/scripts/utils.js',
        '/scripts/extensions/image-captioning/index.js',
        '/scripts/extensions/regex/engine.js'
    ],
    plugins: [
        {
            name: 'lazy-artwork-url',
            async load(id) {
                const extension = id.match(/\.(png|jpe?g)$/i)?.[1]?.toLowerCase();
                if (!extension) return null;
                const path = './' + relative(process.cwd(), id).replaceAll('\\', '/');
                return `export default new URL(${JSON.stringify(path)}, import.meta.url).href;`;
            },
        },
        terser({ format: { comments: /^!/ } })
    ]
};
