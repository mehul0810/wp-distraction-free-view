#!/usr/bin/env bash
set -euo pipefail

# Use a local SVN repository. No credentials or live release operations are needed.
package=${1:?Staged production package required}
scripts=$(cd "$(dirname "$0")" && pwd)
fixture=$(mktemp -d)
trap 'rm -rf "$fixture"' EXIT
svnadmin create "$fixture/repo"
url="file://$fixture/repo"
mkdir -p "$fixture/tree/tags"
for version in 1.0.0 1.1.0 1.3.0; do
    directory="$fixture/tree/tags/$version"
    cp -R "$package" "$directory"
    sed -E "s/^( \* Version: ).*/\\1$version/" "$package/wp-distraction-free-view.php" > "$directory/wp-distraction-free-view.php"
    sed -E "s/^(Stable tag: ).*/\\1$version/" "$package/readme.txt" > "$directory/readme.txt"
    sed -E "s/(define\( 'WPDFV_VERSION', ')[^']*/\\1$version/" "$package/config/constants.php" > "$directory/config/constants.php"
    echo "$version" > "$directory/fixture.txt"
done
cp -R "$fixture/tree/tags/1.1.0" "$fixture/tree/trunk"
cp -R "$fixture/tree/trunk" "$fixture/tree/tags/1.2.0"
# A tag with matching public headers can still carry the wrong runtime constant.
cp "$fixture/tree/trunk/config/constants.php" "$fixture/tree/tags/1.3.0/config/constants.php"
svn import --quiet -m fixture "$fixture/tree" "$url"
for attempt in first retry; do
    bash "$scripts/package-svn-tag.sh" "$url" 1.0.0 "$fixture/$attempt.zip"
    [[ "$(unzip -p "$fixture/$attempt.zip" wp-distraction-free-view/fixture.txt)" == 1.0.0 ]]
done
cmp "$fixture/first.zip" "$fixture/retry.zip"
for invalid in 1.2.0 1.3.0; do
    if bash "$scripts/package-svn-tag.sh" "$url" "$invalid" "$fixture/invalid.zip"; then
        echo "Mismatched SVN release unexpectedly produced an asset" >&2
        exit 1
    fi
    [[ ! -e "$fixture/invalid.zip" ]]
done
