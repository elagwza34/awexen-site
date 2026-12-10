# RBAC and security

Retains the existing CRM permission registry. No permission keys were added. Private integration tables enable RLS and have no browser grants. The definer RPCs form the worker boundary from the exposed RPC schema into the private schema. Each explicitly revokes public and staff execution and grants only service role execution. No raw webhook body is persisted. The worker does not print Graph responses, names, phone numbers, credentials or payloads.

The webhook tests cover signature validation, Page and Form allowlists, body size limits and durable acknowledgement behavior. Database tests cover API grants, lease fencing and replay deduplication. Production RLS regression, new assigned-only scope, retention automation, operational rate controls and data sharing review remain open.
