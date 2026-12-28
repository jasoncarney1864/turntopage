#!/usr/bin/env bash
# Narrates one book and puts the whole site live, from Azure Cloud Shell. This is the
# stand-in for site.yml while GitHub Actions cannot run.
#
# Usage: bash scripts/cloud-shell-deploy.sh <book-id>
#
# Run it from a fresh clone of the book's branch. A deploy replaces the entire site, so it
# stops before touching anything if a book that is live now is missing from the new build.
set -euo pipefail
BOOK=${1:?usage: cloud-shell-deploy.sh <book-id>}
VOICE=en-US-AndrewMultilingualNeural
LIVE=https://turntopage.dev
cd "$(dirname "$0")/.."
ROOT=$PWD

echo "== Adding The Landing Zone V2, which is live but not merged yet (PR 8)"
if [ ! -f books/az-104-v2.json ]; then
  git fetch -q --depth 1 origin az-104-v2-book
  git restore --source=FETCH_HEAD --worktree -- books/az-104-v2.json audio/az-104-v2
fi

echo "== Narrating $BOOK"
az account set --subscription TurnToPage
SPEECH_KEY=$(az cognitiveservices account keys list -n turntopage-speech -g rg-turntopage --query key1 -o tsv)
SPEECH_REGION=westus2 SPEECH_KEY=$SPEECH_KEY node scripts/audio.mjs --book "$BOOK" --voice "$VOICE"
# A book can be live with narration that never reached GitHub. The deploy replaces the whole site, so
# without this its Listen button would disappear.
NARRATED=("audio/$BOOK")
for f in books/*.json; do
  id=$(basename "$f" .json)
  [ ! -f "audio/$id/manifest.json" ] || continue
  NARRATED+=("audio/$id")
  SPEECH_REGION=westus2 SPEECH_KEY=$SPEECH_KEY node scripts/audio.mjs --book "$id" --voice "$VOICE"
done

echo "== Building"
node scripts/check.mjs
node scripts/build.mjs
# The print PDFs need a browser, which Cloud Shell lacks. Reuse the ones from the last built
# site, and take a new book's from print/.
git fetch -q --depth 1 origin site-build
for dir in dist/*/; do
  id=$(basename "$dir"); pdf=$id-print.pdf
  [ -f "books/$id.json" ] || continue
  if [ -f "print/$pdf" ]; then cp "print/$pdf" "$dir$pdf"
  else git show "FETCH_HEAD:$id/$pdf" > "$dir$pdf"; fi
done

echo "== Checking that no live book would disappear"
shelf=$(curl -fsS "$LIVE/?check=$RANDOM")
ids=$(grep -o 'class="book b-[a-z0-9-]*"' <<<"$shelf" | sed 's/.*book b-//; s/"//')
[ -n "$ids" ] || { echo "Could not read the live shelf. Nothing was deployed."; exit 1; }
for id in $ids; do
  [ -f "dist/$id/index.html" ] || { echo "$id is live but missing from this build. Nothing was deployed."; exit 1; }
done

echo "== Deploying"
SWA_CLI_DEPLOYMENT_TOKEN=$(az staticwebapp secrets list -n turntopage -g rg-turntopage --query properties.apiKey -o tsv)
export SWA_CLI_DEPLOYMENT_TOKEN
(cd "$HOME" && npx -y @azure/static-web-apps-cli deploy "$ROOT/dist" --env production) # the CLI must run outside the site folder

echo "== Saving the narration to GitHub"
git add "${NARRATED[@]}"
git diff --cached --quiet || git -c user.name=jasoncarney1864 -c user.email=jasoncarney1864@users.noreply.github.com commit -qm "Add narration for $BOOK"
gh auth setup-git 2>/dev/null || true
if GIT_TERMINAL_PROMPT=0 git push -q; then echo "ALL DONE: $LIVE/$BOOK/"
else echo "THE SITE IS DEPLOYED: $LIVE/$BOOK/ but the narration is not saved to GitHub yet. Sign in with: gh auth login -h github.com -p https -w   then: cd $ROOT && gh auth setup-git && git push"; fi
