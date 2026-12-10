#!/usr/bin/env bash
# Run the API suites against the dedicated, locked API dependencies.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
test_runtime=$(mktemp -d)
trap 'rm -rf -- "$test_runtime"' EXIT
cd "$root"
if [ ! -e FlappyJournal/node_modules/jest/bin/jest.js ]; then
  (cd FlappyJournal && npm ci --ignore-scripts --no-audit --no-fund)
fi
cp server/api/package{,-lock}.json "$test_runtime/"
(cd "$test_runtime" && npm ci --ignore-scripts --no-audit --no-fund)
mkdir -p "$test_runtime"/{server/api,server/common,server/consciousness/persistence,shared,tests/api,FlappyJournal}
cp server/api/{auth,metrics,server}.js server/api/openapi.yaml "$test_runtime/server/api/"
cp -R server/api/routes server/api/services "$test_runtime/server/api/"
cp server/common/{config,id,logger,safeEventEmitter,storeFactory,tracing}.js "$test_runtime/server/common/"
cp server/consciousness/dna-sigil-reality-encoding.js "$test_runtime/server/consciousness/"
cp server/consciousness/persistence/{InMemoryStore,PostgresStore}.js "$test_runtime/server/consciousness/persistence/"
cp tests/api/*.{js,cjs} "$test_runtime/tests/api/"
ln -s "$root/FlappyJournal/node_modules" "$test_runtime/FlappyJournal/node_modules"
"$test_runtime/node_modules/.bin/esbuild" shared/secretBootstrap.ts --bundle --platform=node --target=node20 --format=esm --outfile="$test_runtime/shared/secretBootstrap.js"
node --experimental-vm-modules "$root/FlappyJournal/node_modules/jest/bin/jest.js" --config "$test_runtime/tests/api/jest.config.cjs" --runInBand
