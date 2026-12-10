#!/usr/bin/env bash
# Console menu + web GUI together (both use the same arrays and .txt files).
# Web GUI only:  ./run.sh --web --open
set -e
cd "$(dirname "$0")"
mkdir -p out
javac --release 17 -encoding UTF-8 -d out src/ecobox/*.java
java -cp out ecobox.MainApp "$@"
