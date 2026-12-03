// GitHub Pages has no server-side routing. Copying index.html to 404.html
// makes deep links like /absences load the app instead of a GitHub 404.
// .nojekyll stops GitHub from skipping files that start with "_".
import { copyFileSync, writeFileSync } from 'node:fs';

copyFileSync('dist/index.html', 'dist/404.html');
writeFileSync('dist/.nojekyll', '');
console.log('Prepared dist/ for GitHub Pages (404.html, .nojekyll).');
