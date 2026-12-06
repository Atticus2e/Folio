#!/usr/bin/env sh
# Sends this workspace's commits to GitHub so Cloudflare rebuilds the site.
#
#   bun run push
#
# The remote and the key are local only: `.git-remote` holds the repo URL and
# `~/.ssh/folio_deploy` the deploy key (repo Settings → Deploy keys, write access).
set -e
cd "$(dirname "$0")/.."

REMOTE=$(cat .git-remote 2>/dev/null || echo "")
if [ -z "$REMOTE" ]; then
  echo "No repo configured. Put the SSH URL in .git-remote, e.g."
  echo "  git@github.com:your-name/folio.git"
  exit 1
fi

# The key lives inside the project (gitignored) because the sandbox home
# directory can be reset between sessions, which would lose ~/.ssh.
KEY="$PWD/.keys/folio_deploy"
[ -f "$KEY" ] || KEY="$HOME/.ssh/folio_deploy"
export GIT_SSH_COMMAND="ssh -i $KEY -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new"

git config user.email >/dev/null 2>&1 || git config user.email "folio@workspace"
git config user.name >/dev/null 2>&1 || git config user.name "Folio workspace"

git remote get-url origin >/dev/null 2>&1 || git remote add origin "$REMOTE"
git remote set-url origin "$REMOTE"

if [ -n "$(git status --porcelain)" ]; then
  git add -A
  git commit -qm "${1:-Update from the Folio workspace}" || true
fi

git push -u origin "$(git rev-parse --abbrev-ref HEAD)"
