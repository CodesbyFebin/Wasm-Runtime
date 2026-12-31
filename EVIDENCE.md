# RC310 evidence and supplemental browser checks

Historical candidate [384022ad7450ee7ba8c1f09681f7152e652a0860](https://github.com/CodesbyFebin/Wasm-Runtime/commit/384022ad7450ee7ba8c1f09681f7152e652a0860) and [its hosted run](https://github.com/CodesbyFebin/Wasm-Runtime/actions/runs/52947755705) are separate from the subsequent policy and browser tests on this branch. The historical archive SHA-256 is a0cd900b57b64499c111e52dbf64d4ea04b20dfc58140d9b7b2c54504288fb19. It contained 1,971 entries and passed 219 local tests. The original matrix covered 62 contexts, 12 workspace launches, 372 browser-module pairs, 382 signed entries, 2,904 WASM checks and 72 Blood observations. Those results never confer approval on another ZIP.

The new compatibility workflow runs a pinned capability module on a local HTTP fixture. Each target renders a 128-cell grid before and after changing the permission mask. It checks 65,536 pixels against a CPU oracle and requires exactly 8,192 changed pixels. The protocol and commit are recorded with the two screenshots. Check the run associated with the selected commit before relying on its results.

The desktop master and server candidate are tracked separately on qualification/rc320. No human approval or production release is recorded by this document.

## Reviewer registration

The [bot directory lookup](https://github.com/CodesbyFebin/Wasm-Runtime/actions/runs/52983065886) returned user ID 376035113. GitHub assigned private App ID 6483278. The [policy audit](https://github.com/CodesbyFebin/Wasm-Runtime/actions/runs/53022119113) verified the live account, repository and production environment and ran eight signature and input tests. No signing credentials or production authorization are included. No earlier ZIP is reclassified by this change.
