#!/bin/bash
# Run in numeric_dictionary with an empty directory as argument.
set -euo pipefail
manifest=$PWD/external.sha256
mkdir -p "${1:?target directory}"
cd "$1"
for d in hun-eng/0.4.1 eng-hun/0.2.1; do
  curl -fsSL "https://download.freedict.org/dictionaries/$d/freedict-${d/\//-}.src.tar.xz" | tar -xJ --no-same-owner "${d%/*}/${d%/*}.tei"
done
curl -fsSL https://raw.githubusercontent.com/LibreOffice/dictionaries/74b6ae2a2df22fd9d6e253f0391ac3a67cb7b3f8/hu_HU/hu_HU.aff -o hu.aff
curl -fsSL https://raw.githubusercontent.com/nltk/nltk_data/gh-pages/packages/corpora/wordnet.zip -o wn.zip
sha256sum -c "$manifest"
python3 -m zipfile -e wn.zip .
