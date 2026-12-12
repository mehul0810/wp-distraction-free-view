#!/usr/bin/env bash
set -euo pipefail

# Run only against a newly installed CI site. WP-CLI and the database are prepared by the caller.
core=${1:?Disposable WordPress directory required}
archive=${2:?Candidate release ZIP required}
previous=${3:?Published 1.9.0 ZIP required}
wp=(wp --path="$core" --skip-packages)
slug=wp-distraction-free-view
url=$("${wp[@]}" option get home)
[[ "$url" =~ ^http://127\.0\.0\.1:([0-9]+)$ ]] || { echo "Expected a disposable loopback URL" >&2; exit 1; }
port=${BASH_REMATCH[1]}
"${wp[@]}" plugin install "$previous" --activate
[[ "$("${wp[@]}" plugin get "$slug" --field=version)" == 1.9.0 ]]
"${wp[@]}" option patch update wpdfv_settings button_text 'Read the package fixture'
post=$("${wp[@]}" post create --post_type=post --post_status=publish --post_title='Package upgrade fixture' \
    --post_content='<!-- wp:shortcode -->[wpdfv]<!-- /wp:shortcode --><!-- wp:paragraph --><p>This article came from the installed ZIP fixture.</p><!-- /wp:paragraph -->' --porcelain)
"${wp[@]}" plugin install "$archive" --force
"${wp[@]}" plugin is-active "$slug"
expected=$(node -p 'require("./package.json").version')
[[ "$("${wp[@]}" plugin get "$slug" --field=version)" == "$expected" ]]
[[ "$("${wp[@]}" option pluck wpdfv_settings button_text)" == 'Read the package fixture' ]]

php -S "127.0.0.1:$port" -t "$core" >"$core/server.log" 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
for attempt in {1..30}; do
    kill -0 "$server" || { cat "$core/server.log" >&2; exit 1; }
    if curl --fail --silent --output /dev/null "$url/?p=$post"; then break; fi
    sleep 1
done
WPDFV_PACKAGE_POST_URL="$url/?p=$post" npx --no-install playwright test tests/browser/installed-package.spec.js
