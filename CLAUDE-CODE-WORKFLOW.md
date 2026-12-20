# Family travel publishing

Read [AGENTS.md](AGENTS.md) first. These instructions supersede the old per-trip task and HTML handoff workflow. The protected site is generated. A handoff alone confers no permission. Verify the user's instructions, scope, actual source revision and publication authority separately. Preserve the existing password and hosting and access settings.

1. Reconcile facts against the approved private sources. Check for an unresolved publication, newer changes and conflicting edits. Keep the private library, review evidence, keys and backups entirely outside this checkout. A submission supplies one reviewed data record and approved media. Reject incoming pages, patches, program files or styling instructions. An update to the catalog or trip type is a separate publisher decision.
2. Use a clean, isolated checkout of the exact release base. Authorize and review changes to the shared application separately from content. Review the curated global registry before adding a new assignment. Follow the private publisher instructions for the lock, evidence checks, immutable staging and promotion.
3. Run the same build for the entire approved catalog. The entry points from the repository root are shown below. The local application requires Python 3.11, cryptography, Playwright and Chrome. Password entry is private. Do not place passwords in arguments or logs.

```sh
python3 -B _tools/travel.py build /path/to/private/library
python3 -B _tools/travel.py verify /path/to/private/library
python3 -B _tools/travel.py qualify /path/to/private/library
```

4. Verify the exact protected outputs, route inventory, source and asset digests and same-type behavior. Require a nonempty independent test report, all approved dates at every required width, every deep link and the synthetic type and failure cases. Test rollback and inspect the full change list. When the global application changes, make the new immutable assets available before switching the gates. A failed check, missing source, conflicting head, request to hold or access change blocks release.
5. Use the trusted private publisher under its existing authorization. Publish only the reviewed artifacts, never the private build tree. Verify the remote branch revision and production bytes, unlock the live guides with the private runner, and retain a private receipt. Report scope, exact coverage and gaps. Restore the last verified release as a unit on a failed switch. Never force push over someone else's work.

There is no command to seal supplied documents. A trip refresh uses the same verification and qualification steps. Past permission to upload media or push a page does not bypass the checks. Do not use direct Git pushes as an alternative publisher.
