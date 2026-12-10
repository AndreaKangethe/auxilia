# Service directory management

The service directory is data, not application code. It starts empty: no phone numbers or provider details are shipped as pre-verified facts.

## Who can manage it

After the Amplify backend is deployed, Cognito contains a `ServiceManagers` group. A trusted organization administrator must add the appropriate team accounts to that group through the Cognito user-pool console. Public self-signup does not grant management permissions. Users outside the group can sign in but cannot create, edit, or delete directory records.

In the app, open **Manage service directory** from the footer and sign in with an authorized team account. The team panel supports:

- **Add:** create a new pending or verified entry.
- **Edit:** update the provider details, source, status, or active state.
- **Deactivate:** keep the record for future reference while removing it from public results.
- **Remove:** permanently delete the record.

## Verification and publication

Each entry requires a name, type, campus/area, hours, phone, HTTPS service URL, and HTTPS provider-verification source. To mark an entry `verified`, provide the date when the team confirmed its details directly with the provider. A pending, inactive, or undated record is never returned by the public `GET /api/services` endpoint, even if a client tries to request it.

Recheck phone numbers, hours, and links with the provider before submission and periodically while the app remains live. When details cannot be reconfirmed, set the record to pending or inactive until reverified. Do not treat a search result or third-party directory as provider confirmation.

## Access boundaries

- Anonymous users read the published directory through the Lambda Function URL; they have no direct AppSync or DynamoDB access.
- Authenticated users have read-only access to the AppSync model.
- `ServiceManagers` members can create, update, and delete records through AppSync.
- The public API returns only the approved display fields and sets `Cache-Control: no-store`.

The application does not currently record a separate reviewer identity or change history. Record operational verification evidence in the team's approved process, and do not mark a contact verified unless that evidence exists.
