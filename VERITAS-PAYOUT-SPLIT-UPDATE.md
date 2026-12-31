# VERITAS — Contract payout split update

Updated `contracts.html`:
- Categories Грибы, Дерево, Ферма and Рыба split the gross contract amount 90% to the participant and 10% to the organization.
- The form shows gross total, participant share and organization share.
- The payout request `amount` stores the participant's 90% share, so approval credits only that amount to the participant balance.
- The request details and comment retain the gross total and split for audit/display.
- All other contract categories retain their previous 100% payout behavior.

No database schema or existing records were changed. The 10% organization share is recorded in request details; no separate organization treasury account was configured by this update.
