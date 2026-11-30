#!/bin/sh
# Builds dist/cube-atlantis.zip with the same layout as this folder
# (metadata.json and contents/ at the top level of the archive).
set -eu

cd "$(dirname "$0")/.."

python3 -m json.tool metadata.json > /dev/null
xmllint --noout contents/config/main.xml

mkdir -p dist
rm -f dist/cube-atlantis.zip
zip -r -q -X dist/cube-atlantis.zip metadata.json contents -x '*.DS_Store'

unzip -l dist/cube-atlantis.zip
