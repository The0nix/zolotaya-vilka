#!/bin/sh
# Собирает игру в один файл index.html из кусочков в src/
cd "$(dirname "$0")" || exit 1
cat src/head.html src/0*.js src/tail.html > index.html
echo "index.html собран ($(wc -c < index.html | tr -d ' ') байт)"
