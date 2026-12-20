#!/usr/bin/env bash
set -uo pipefail

usage="usage: reply-threads <owner>/<repo> <pr number> <dir of <thread id>.md answers, each with an optional <thread id>.then.md follow-up>; a posted file gets its comment link in <file>.url and is not posted again"

reply='mutation($thread:ID!,$body:String!){addPullRequestReviewThreadReply(input:{pullRequestReviewThreadId:$thread,body:$body}){comment{url}}}'
pending='query($owner:String!,$repo:String!,$pr:Int!){repository(owner:$owner,name:$repo){pullRequest(number:$pr){reviews(states: PENDING, first: 20){nodes{id comments{totalCount}}}}}}'

post() {
  local thread="$1" file="$2" label="$3" url
  if [[ -s "$file.url" ]]; then
    echo "$thread $label earlier $(cat "$file.url")"
    return
  fi
  url="$(gh api graphql -f query="$reply" -f thread="$thread" -f body="$(cat "$file")" --jq '.data.addPullRequestReviewThreadReply.comment.url' </dev/null)"
  if [[ "$url" == https://* ]]; then
    echo "$url" > "$file.url"
    echo "$thread $label $url"
  else
    echo "$thread not posted: $file${url:+ ($url)}"
    failed=1
  fi
}

main() {
  [[ "$#" == 3 && "$1" == */* && "$2" =~ ^[0-9]+$ && -d "$3" ]] || { echo "$usage"; exit 2; }
  local repo="$1" pr="$2" dir="$3" file thread left
  shopt -s nullglob
  local answers=() followups=()
  for file in "$dir"/*.md; do
    if [[ "$file" == *.then.md ]]; then followups+=("$file"); else answers+=("$file"); fi
  done
  [[ "${#answers[@]}" -gt 0 ]] || { echo "no <thread id>.md answer in $dir"; echo "$usage"; exit 2; }
  failed=0
  for file in "${answers[@]}"; do
    thread="$(basename "$file" .md)"
    post "$thread" "$file" answered
  done
  for file in "${followups[@]}"; do
    thread="$(basename "$file" .then.md)"
    if [[ -s "$dir/$thread.md.url" ]]; then
      post "$thread" "$file" "followed up"
    else
      echo "$thread follow-up held: its answer is not posted"
    fi
  done
  left="$(gh api graphql -f query="$pending" -f owner="${repo%%/*}" -f repo="${repo#*/}" -F pr="$pr" --jq '.data.repository.pullRequest.reviews.nodes[] | "\(.id) \(.comments.totalCount)"' </dev/null)"
  while read -r review count; do
    [[ -n "$review" ]] || continue
    echo "pending review $review holds $count comments nobody else sees: submit it with gh api graphql -f query='mutation{submitPullRequestReview(input:{pullRequestReviewId:\"$review\",event:COMMENT}){pullRequestReview{url}}}'"
    failed=1
  done <<<"$left"
  exit "$failed"
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then main "$@"; fi
