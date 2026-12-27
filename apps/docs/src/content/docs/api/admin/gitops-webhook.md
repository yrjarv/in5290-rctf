---
title: "`<route>POST</route>` Synchronize challenges from Git"
description: "`<route>POST /api/v2/admin/gitops/webhook</route>`"
order: 5
---

Synchronizes challenges from the configured Git repository. Call this endpoint from a GitHub push workflow using an rCTF admin token with the `challsWrite` permission.

Configure `IN5290_GITHUB_URL` as an SSH clone URL and `IN5290_GITHUB_SSH_KEY` as the private key authorized to read it. Each challenge must be stored as `<category>/<challenge>/chall.json` from the repository root.

Each `chall.json` provides `name`, `description`, `flag`, `hidden`, `releaseTime`, and `points`. `points` is a non-negative integer and sets both the minimum and maximum challenge score. `hidden` is a boolean. `releaseTime` uses `yyyy-mm-dd hh:mm:ss` in the API server's local timezone, or `null` for no scheduled release. `flag` can be a string for an exact match, or a regex object with a `pattern` and `caseSensitive` boolean. Regex patterns match anywhere in the submission unless anchored; `caseSensitive: false` ignores letter case. For example, a pattern of `Oslo` with case sensitivity disabled accepts `Oslo`, `Norwegian Capital Oslo`, and `oslo`. The category is read from the challenge's directory. Other JSON fields are ignored. A challenge with the same name and category is updated in place; repository challenges not found on rCTF are created, and rCTF challenges absent from the repository are deleted.

```json
{
  "name": "Example",
  "description": "Find the flag.",
  "flag": "flag{example}",
  "hidden": false,
  "releaseTime": "2027-01-15 12:30:45",
  "points": 400
}
```

```json title="Regex flag"
{
  "name": "Capital",
  "description": "Name Norway's capital.",
  "flag": {
    "pattern": "Oslo",
    "caseSensitive": false
  },
  "hidden": false,
  "releaseTime": null,
  "points": 100
}
```

```yaml title="GitHub Actions"
- name: Sync rCTF challenges
  run: curl --fail-with-body -X POST "$RCTF_URL/api/v2/admin/gitops/webhook" -H "Authorization: Bearer $RCTF_TOKEN"
  env:
    RCTF_URL: ${{ secrets.RCTF_URL }}
    RCTF_TOKEN: ${{ secrets.RCTF_TOKEN }}
```

The response reports the number of challenges created, replaced, and deleted.
