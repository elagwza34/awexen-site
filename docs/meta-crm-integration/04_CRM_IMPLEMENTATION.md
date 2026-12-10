# CRM implementation

Imported leads appear in the existing Clients workspace with source `meta_lead_ads`, stage `lead`, and no assignment. Existing CRM assignment, follow-up, and deal workflows remain the entry points for users with their current permissions.

The queue deduplicates by Meta lead ID. Deduplication across distinct leads with the same contact information, assigned-only access, scoring, new stages, Meta detail UI and integration management UI are pending.
