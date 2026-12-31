# VERITAS Admin Cleanup v1

Changes in this build:
- Removed the contracts/payout summary cards and quick links from the admin overview.
- Kept the contracts cooldown/limit manager only.
- Removed the contract submission queue and its history from the visible admin panel.
- Removed the payouts section from the visible admin navigation and panel.
- Increased typography across the admin panel.
- Rejected accounts are filtered from the visible owner access queue.
- Added SQL RPC `resubmit_own_registration()` for a signed-in rejected user to return their own profile to `pending`.

Apply `supabase/veritas_access_workflow_v1.sql` in Supabase SQL Editor.

Security note:
- Blocking in the current workflow is account-level (`profiles.approval_status = 'blocked'`).
- IP bans require trusted server-side IP capture in an Edge Function and a maintained denylist.
- Hardware/device fingerprint bans are not implemented: browser fingerprints are unstable, spoofable, and can affect shared devices. Do not treat them as reliable identity proof.
- This package does not claim to block an IP or physical device.
