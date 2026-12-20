#!/usr/bin/env bash
set -euo pipefail

usage="usage: clone-scan.sh <range> <report dir> [root...]"
[[ "$#" -ge 2 ]] || { echo "$usage" >&2; exit 2; }
range="$1" report="$2"
shift 2
roots=("$@")
[[ "${#roots[@]}" -gt 0 ]] || roots=(.)

mkdir -p "$report"
report="$(cd "$report" && pwd -P)"
cd "$(git rev-parse --show-toplevel)"
top="$(pwd -P)"

for root in "${roots[@]}"; do
  [[ -d "$root" && "$(cd "$root" && pwd -P)/" == "$top/"* ]] || { echo "clone-scan: root $root is not a directory inside $top" >&2; exit 2; }
done

if ! command -v jscpd >/dev/null; then
  echo "jscpd is not installed here, so no clone scan ran" > "$report/clones.txt"
  cat "$report/clones.txt"
  exit 0
fi

jscpd --silent --no-tips --reporters json --output "$report" --absolute \
  --min-tokens 50 --cross-formats js-ts \
  --ignore "**/__snapshots__/**,**/fixtures/**,**/*.generated.*" "${roots[@]}" > /dev/null
git diff -U0 "$range" | awk '/^diff --git /{f=""} /^\+\+\+ b\//{f=substr($0,7)} /^\+\+\+ \/dev\/null/{f=""} /^@@/{split($3,a,/[+,]/); n=(a[3]=="")?1:a[3]; if(f!="" && n>0) print f"\t"a[2]"\t"a[2]+n-1}' > "$report/hunks.txt"
jq -r --arg top "$top/" '.duplicates[] | [(.firstFile.name | ltrimstr($top)), .firstFile.start, .firstFile.end, (.secondFile.name | ltrimstr($top)), .secondFile.start, .secondFile.end, .lines] | @tsv' "$report/jscpd-report.json" > "$report/pairs.tsv"
awk -F'\t' 'NR==FNR { h[$1] = h[$1] " " $2 ":" $3; next } function hit(f, s, e,   n, r, i, p) { n = split(h[f], r, " "); for (i = 1; i <= n; i++) { split(r[i], p, ":"); if (s <= p[2] && e >= p[1]) return 1 } return 0 } hit($1, $2, $3) || hit($4, $5, $6) { printf "%s:%s-%s ~ %s:%s-%s (%s lines)\n", $1, $2, $3, $4, $5, $6, $7 }' "$report/hunks.txt" "$report/pairs.tsv" > "$report/clones.txt"
rm "$report/jscpd-report.json"
echo "clone-scan: $(wc -l < "$report/pairs.tsv" | tr -d ' ') pairs in ${roots[*]}, $(wc -l < "$report/clones.txt" | tr -d ' ') touching the change, in $report/clones.txt"
