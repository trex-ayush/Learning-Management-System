import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';

// Tailwind 3 claims native `@layer base/components/utilities`; skip the Video.js skin CSS that uses them
const NOT_TAILWIND = /node_modules|components[\\/]videojs/;
const appCssOnly = (plugin) => ({
    ...plugin,
    plugins: plugin.plugins.map((run) => (root, result) =>
        NOT_TAILWIND.test(root.source?.input.file || '') ? undefined : run(root, result)),
});

export default {
    plugins: [appCssOnly(tailwindcss()), autoprefixer],
};
