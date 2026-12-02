# Deploy AWEXEN on Supabase and Hostinger

Build the React frontend with the Supabase project URL and public key only. Keep privileged credentials in server environment settings. Deploy the versioned Supabase database and Edge changes to isolated staging before preparing a production release. Use the active function list in `supabase/config.toml`.

The static build is published from `frontend/dist/`. Verify public navigation, staff sign-in, role-controlled write paths, the calculator, contact submissions, and shared Storage. For changes that remove retired resources, use the separate [database, backup and Storage procedure](audits/lms-removal/README.md) before scheduling deployment.
