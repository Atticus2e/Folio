#!/usr/bin/env sh
# Pushes this workspace's commits to the GitHub repo configured in .git-remote.
#
# The workspace is a normal git repo; only the remote URL and the SSH key are
# local. Run this from the workspace or let an assistant run it after changes.
set -e
cd "$(dirname "$0")/.."

if [ ! -f .git-remote ]; then
  echo "No remote configured. Write the repo URL into .git-remote as:"
  echo "  git@github.com:YOUR-NAME/folio.git"
  exit 1
fi

REMOTE=$(cat .git-remote)
export GIT_SSH_COMMAND="ssh -i $HOME/.ssh/folio_deploy -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new"

git remote remove origin 2>/dev/null || true
git remote add origin "$REMOTE"

# GitHub requires a user identity; this one is local to the workspace.
git config user.email >/dev/null 2>&1 || git config user.email "folio@workspace"
git config user.name >/dev/null 2>&1 || git config user.name "Folio workspace"

echo "Pushing to $REMOTE"
git push -u origin main
