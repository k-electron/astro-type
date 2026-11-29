#!/bin/zsh
# PROTOTYPE (#199): build the standalone prototype and deploy it to its own Worker,
# https://astro-type-galaxy-prototype.k-electron.workers.dev. Needs a local `wrangler login`.
# Remove it with: pnpm exec wrangler delete --name astro-type-galaxy-prototype
set -e
here=${0:a:h}; root=$here/../../../..
cd $root
rm -rf $here/site
NODE_ENV=development VITE_GALAXY_STANDALONE=1 ./node_modules/.bin/vite build --base ./ --outDir $here/site --emptyOutDir
./node_modules/.bin/wrangler deploy --config $here/wrangler.jsonc
