#!/bin/sh
# Publish-safety scanner. Fails (exit 1) if anything about to be committed, pushed or
# deployed contains secrets or personal data.
#
#   scripts/check-publish.sh staged          # staged changes + commit identity (pre-commit)
#   scripts/check-publish.sh message FILE    # a commit message (commit-msg)
#   scripts/check-publish.sh range A..B      # every commit in a range: files, contents,
#                                            # messages, author/committer (pre-push)
#   scripts/check-publish.sh worktree        # every file git would publish now (tracked +
#                                            # untracked, minus .gitignore'd)
#   scripts/check-publish.sh tree [REV]      # every file in a commit (default HEAD)
#   scripts/check-publish.sh dir PATH        # every file in a folder (e.g. dist before deploy)
#
# Personal strings live in .git/info/sensitive-patterns (one per line, case-insensitive,
# fixed strings). That file is inside .git, so it is never committed or pushed.
set -u

mode=${1:-}
arg=${2:-}
root=$(git rev-parse --show-toplevel) || exit 2
cd "$root" || exit 2
tmp=$(mktemp -d "${TMPDIR:-/tmp}/check-publish.XXXXXX") || exit 2
trap 'rm -rf "$tmp"' EXIT

local_patterns="$(git rev-parse --git-common-dir)/info/sensitive-patterns"
fail=0
report() { echo "✗ $1"; fail=1; }

# --- Rules ------------------------------------------------------------------------------

# File names that must never be published.
blocked_names='(^|/)\.env($|\.)|\.(pem|key|p12|pfx|keystore|jks|mobileprovision|cer|crt|der|kdbx|sqlite|sqlite3|db)$|(^|/)id_(rsa|dsa|ecdsa|ed25519)|(^|/)(credentials|secrets?|service-account)[^/]*$|(^|/)\.npmrc$|(^|/)\.netrc$|(^|/)\.git-credentials$|(^|/)moj-plan\.md$|(^|/)prompt_claude_code\.md$|(^|/)\.claude/settings\.local\.json$|(^|/)CLAUDE\.local\.md$|\.(jpe?g|heic|heif|png|gif|webp|avif|bmp|tiff?|dng|raw|mov|mp4|m4v|zip|gz|tar|7z|rar|pdf|docx?|xlsx?|csv)$'
allowed_names='(^|/)\.env\.example$'

# Secret-looking content.
secret_re='AKIA[0-9A-Z]{16}|ASIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|sk-ant-[A-Za-z0-9_-]{20,}|sk-(proj-)?[A-Za-z0-9_-]{32,}|xox[abprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{35}|glpat-[A-Za-z0-9_-]{20,}|npm_[A-Za-z0-9]{36}|eyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}|(api[_-]?key|secret|token|passw(or)?d|auth)["'"'"']?[[:space:]]*[:=][[:space:]]*["'"'"'][^"'"'"'[:space:]]{12,}["'"'"']|://[^/[:space:]:@]+:[^/[:space:]@]+@'

# Personal data that is not in the local list: e-mail addresses (except allowed ones),
# absolute home/volume paths.
email_re='[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}'
email_ok='@users\.noreply\.github\.com|@anthropic\.com|@example\.(com|org)|noreply@|@vitejs\.dev'
path_re='/Users/[A-Za-z0-9._-]+|/home/[A-Za-z0-9._-]+|/Volumes/[A-Za-z0-9._ -]+|[A-Za-z]:\\\\Users\\\\'

# This scanner and the hooks contain the rules themselves; they are excluded from content
# rules (review them by eye) but still checked against the personal list.
self_files='^(scripts/check-publish\.sh|\.githooks/[^/]+)$'

# --- Helpers ----------------------------------------------------------------------------

check_names() { # $1 = file with one path per line
  bad=$(grep -E -i "$blocked_names" "$1" | grep -v -E "$allowed_names")
  [ -n "$bad" ] && report "Forbidden files:
$(printf '%s\n' "$bad" | sed 's/^/    /')"
}

# $1 = file with text lines (may be prefixed "path:line:"), $2 = description
check_text() {
  hits=$(grep -n -E -i "$secret_re" "$1" | cut -c1-200)
  [ -n "$hits" ] && report "Possible secrets in $2:
$(printf '%s\n' "$hits" | sed 's/^/    /')"
  hits=$(grep -n -o -E "$email_re" "$1" | grep -v -E -i "$email_ok")
  [ -n "$hits" ] && report "E-mail addresses in $2:
$(printf '%s\n' "$hits" | sed 's/^/    /')"
  hits=$(grep -n -E "$path_re" "$1" | cut -c1-200)
  [ -n "$hits" ] && report "Local file paths in $2:
$(printf '%s\n' "$hits" | sed 's/^/    /')"
  check_personal "$1" "$2"
}

check_personal() { # $1 = file, $2 = description
  [ -s "$local_patterns" ] || return 0
  grep -v -E '^[[:space:]]*(#|$)' "$local_patterns" > "$tmp/personal"
  [ -s "$tmp/personal" ] || return 0
  hits=$(grep -n -i -F -f "$tmp/personal" "$1" | cut -c1-200)
  [ -n "$hits" ] && report "Personal data (from your local list) in $2:
$(printf '%s\n' "$hits" | sed 's/^/    /')"
}

# Strings allowed in commit identity only (e.g. a GitHub username that contains a surname).
# One per line in .git/info/sensitive-allow-identity; removed before the personal check.
allow_identity="$(git rev-parse --git-common-dir)/info/sensitive-allow-identity"

check_identity() { # $1 = "Name <email>" line(s), $2 = description
  printf '%s\n' "$1" > "$tmp/ident"
  emails=$(grep -o -E '<[^>]*>' "$tmp/ident" | tr -d '<>' | sort -u)
  for e in $emails; do
    case "$e" in
      *@users.noreply.github.com|noreply@github.com) ;;
      *) report "$2 uses e-mail '$e'. Use your GitHub noreply address:
    git config user.email '<id>+<username>@users.noreply.github.com'" ;;
    esac
  done
  if [ -s "$allow_identity" ]; then
    # Literal (non-regex) removal of each allowed string.
    awk 'NR == FNR { if ($0 !~ /^[[:space:]]*(#|$)/) allow[++n] = $0; next }
         { line = $0
           for (i = 1; i <= n; i++) {
             out = ""
             while ((p = index(tolower(line), tolower(allow[i]))) > 0) {
               out = out substr(line, 1, p - 1); line = substr(line, p + length(allow[i]))
             }
             line = out line
           }
           print line }' "$allow_identity" "$tmp/ident" > "$tmp/ident.filtered"
    mv "$tmp/ident.filtered" "$tmp/ident"
  fi
  check_personal "$tmp/ident" "$2"
}

# Only added lines of a diff, prefixed with the file name. Self files are skipped for
# content rules and collected separately for the personal check.
added_lines() { # reads a unified diff on stdin
  awk -v selfre="$self_files" -v selfout="$tmp/self-lines" '
    /^\+\+\+ / { f = substr($0, 7); next }
    /^\+/      { if (f ~ selfre) print f ": " substr($0, 2) > selfout; else print f ": " substr($0, 2) }'
}

scan_file_list() { # $1 = list of paths (relative to $2 dir), $2 = base dir
  : > "$tmp/content"
  : > "$tmp/self-content"
  while IFS= read -r f; do
    p="$2/$f"
    [ -f "$p" ] || continue
    if grep -I -q . "$p" 2>/dev/null || [ ! -s "$p" ]; then
      if printf '%s\n' "$f" | grep -q -E "$self_files"; then
        sed "s|^|$f: |" "$p" >> "$tmp/self-content"
      else
        sed "s|^|$f: |" "$p" >> "$tmp/content"
      fi
    else
      # Binary: look for readable strings (catches text hidden in images/fonts/etc).
      strings -n 6 "$p" 2>/dev/null | sed "s|^|$f (binary): |" >> "$tmp/content"
    fi
  done < "$1"
}

# --- Modes ------------------------------------------------------------------------------

case "$mode" in
  staged)
    git diff --cached --name-only --diff-filter=ACMR > "$tmp/names"
    check_names "$tmp/names"
    git diff --cached -U0 --diff-filter=ACMR --no-color --text | added_lines > "$tmp/added"
    check_text "$tmp/added" "staged changes"
    [ -f "$tmp/self-lines" ] && check_personal "$tmp/self-lines" "staged changes (scanner/hooks)"
    check_identity "$(git var GIT_AUTHOR_IDENT | sed 's/>.*/>/')" "Commit author"
    check_identity "$(git var GIT_COMMITTER_IDENT | sed 's/>.*/>/')" "Committer"
    ;;

  message)
    [ -f "$arg" ] || { echo "usage: $0 message FILE"; exit 2; }
    grep -v '^#' "$arg" > "$tmp/messages"
    check_text "$tmp/messages" "commit message"
    ;;

  range)
    [ -n "$arg" ] || { echo "usage: $0 range A..B"; exit 2; }
    git log --format='%an <%ae>%n%cn <%ce>' "$arg" > "$tmp/idents"
    [ -s "$tmp/idents" ] && check_identity "$(cat "$tmp/idents")" "Commit identity in $arg"
    git log --format='%B' "$arg" > "$tmp/messages"
    check_text "$tmp/messages" "commit messages"
    git log --name-only --format= --diff-filter=ACMR "$arg" | sort -u | grep -v '^$' > "$tmp/names"
    check_names "$tmp/names"
    git log -p -U0 --no-color --text --format= --diff-filter=ACMR "$arg" | added_lines > "$tmp/added"
    check_text "$tmp/added" "pushed commits"
    [ -f "$tmp/self-lines" ] && check_personal "$tmp/self-lines" "pushed commits (scanner/hooks)"
    ;;

  worktree)
    git ls-files --cached --others --exclude-standard | sort -u > "$tmp/names"
    check_names "$tmp/names"
    scan_file_list "$tmp/names" "$root"
    check_text "$tmp/content" "working tree"
    check_personal "$tmp/self-content" "scanner/hooks"
    ;;

  tree)
    rev=${arg:-HEAD}
    git ls-tree -r --name-only "$rev" > "$tmp/names"
    check_names "$tmp/names"
    mkdir -p "$tmp/tree"
    git archive "$rev" | tar -x -C "$tmp/tree"
    scan_file_list "$tmp/names" "$tmp/tree"
    check_text "$tmp/content" "files at $rev"
    check_personal "$tmp/self-content" "scanner/hooks at $rev"
    ;;

  dir)
    [ -d "$arg" ] || { echo "usage: $0 dir PATH"; exit 2; }
    (cd "$arg" && find . -type f | sed 's|^\./||') > "$tmp/names"
    # Build output only: the app icons are allowed, but ONLY if they are byte-for-byte the
    # icons drawn in code by build/pwa.ts (so no photo or screenshot can pass as an icon).
    root=$(git rev-parse --show-toplevel)
    expected=$(cd "$root" && node --input-type=module -e "
      const { ICON_SIZES, drawIcon, encodePng } = await import('./build/pwa.ts');
      const { createHash } = await import('node:crypto');
      for (const [name, size] of Object.entries(ICON_SIZES))
        console.log(name + ' ' + createHash('sha256').update(encodePng(size, drawIcon(size))).digest('hex'));
    " 2>/dev/null) || report "Could not compute the expected app icons (node + build/pwa.ts)."
    : > "$tmp/icons-ok"
    printf '%s\n' "$expected" | while read -r name sum; do
      [ -n "$name" ] && [ -f "$arg/$name" ] || continue
      actual=$(shasum -a 256 "$arg/$name" | cut -d' ' -f1)
      [ "$actual" = "$sum" ] && echo "$name" >> "$tmp/icons-ok"
    done
    grep -v -x -F -f "$tmp/icons-ok" "$tmp/names" > "$tmp/names-checked" || true
    check_names "$tmp/names-checked"
    scan_file_list "$tmp/names" "$arg"
    check_text "$tmp/content" "folder $arg"
    ;;

  *)
    sed -n '2,18p' "$0"; exit 2 ;;
esac

if [ "$fail" -ne 0 ]; then
  echo "Blocked by scripts/check-publish.sh ($mode). Fix the items above."
  exit 1
fi
[ -s "$local_patterns" ] || echo "check-publish: warning — no local list at $local_patterns (personal-data check skipped)"
exit 0
