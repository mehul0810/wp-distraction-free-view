#!/usr/bin/env bash
set -euo pipefail

repository=${1:?SVN repository URL required}
version=${2:?Release version required}
archive=${3:?Output ZIP path required}
[[ "$version" =~ ^[0-9]+(\.[0-9]+){1,2}$ ]] || { echo "Invalid stable tag: $version" >&2; exit 1; }

scripts=$(cd "$(dirname "$0")" && pwd)
staging=$(mktemp -d)
trap 'rm -rf "$staging"' EXIT
tag_url="${repository%/}/tags/$version"
revision=$(svn info --non-interactive --show-item revision "$tag_url")
svn export --non-interactive --quiet --ignore-externals -r "$revision" "$tag_url@$revision" "$staging/plugin"
bash "$scripts/check-production-package.sh" "$staging/plugin"
python3 "$scripts/release-archive.py" "$version" "$staging/plugin" "$archive"
