#!/usr/bin/env bash
# Reads the private project into ./content with the read-only key, then removes the key.
set -euo pipefail
umask 077
K="$RUNNER_TEMP/content_key"
trap 'rm -f "$K" "$K.hosts"' EXIT
printf '%s\n' "$CONTENT_SSH_KEY" > "$K"
echo "github.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl" > "$K.hosts"
T="$RUNNER_TEMP/ticket.json"
GIT_SSH_COMMAND="ssh -i $K -o IdentitiesOnly=yes -o UserKnownHostsFile=$K.hosts -o StrictHostKeyChecking=yes" \
  git clone -q --depth 1 --branch "$(jq -r .ref "$T")" "git@github.com:$(jq -r .repo "$T").git" content > /dev/null 2>&1 \
  || { echo "could not read the private project"; exit 1; }
rm -rf content/.git
echo "project ready"
