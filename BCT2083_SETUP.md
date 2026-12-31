# BCT 2083 Academic Resource Hub

The portal is implemented inside the existing Next.js App Router application. MongoDB stores subjects and resource metadata using the existing `lib/mongodb.ts` connection. New resource files are stored in a private Tigris S3-compatible bucket; older resources without a storage provider marker continue to use the existing GridFS bucket.

## Environment

Keep the existing server-only `MONGODB_URI`, `MONGODB_DB`, and `ADMIN_PW` values in the deployment environment. Add a separate signing key for the academic admin session:

```dotenv
BCT2083_ADMIN_SESSION_SECRET=<long-random-secret>
```

Generate a value with `openssl rand -base64 32`. Do not prefix this variable with `NEXT_PUBLIC_`. The admin session is signed, HttpOnly, SameSite=Lax, and expires after 12 hours. The academic admin API is disabled until both `ADMIN_PW` and `BCT2083_ADMIN_SESSION_SECRET` are configured.

Configure Tigris credentials in local `.env.local` and in the deployment provider. Use a bucket-scoped read/write access key; do not enable organization-wide admin access or public bucket access.

```dotenv
TIGRIS_STORAGE_ACCESS_KEY_ID=<tigris-access-key-id>
TIGRIS_STORAGE_SECRET_ACCESS_KEY=<tigris-secret-access-key>
TIGRIS_STORAGE_ENDPOINT=https://t3.storage.dev
TIGRIS_STORAGE_BUCKET_NAME=bct2083-resources-prod
TIGRIS_STORAGE_REGION=auto
```

These variables must remain server-only. Never prefix them with `NEXT_PUBLIC_` or commit `.env.local`.

The browser uploads file bytes directly to Tigris using a five-minute, single-object signed URL, avoiding serverless request-body limits. Configure bucket CORS to allow `PUT` and the `Content-Type` header from `http://localhost:3000`, `https://dhirojpandit.com.np`, and `https://admin.dhirojpandit.com.np`. Keep the bucket itself private. If the bucket has a different production origin or local port, add that exact origin too.

## MongoDB collections

- `subjects`: subject name, slug, course code, description, creation date.
- `resources`: searchable document metadata and either a Tigris `storageKey` or a legacy GridFS `fileId`.
- `announcements`: reserved for portal announcements; an index is initialized with the portal collections.
- `fs.files` and `fs.chunks`: bytes for resources created before the Tigris migration.

The first public subject request inserts replaceable sample subjects if the collection is empty. The first academic API request initializes indexes. Sample subjects can be removed or replaced through the admin dashboard.

## API and limits

- `GET /api/bct2083/subjects`: public subject list and resource counts.
- `GET /api/bct2083/resources`: public paginated search, category/subject filters, and upload-date sorting.
- `GET /api/bct2083/resources/:id/file`: access-controlled preview/download; Tigris objects use short-lived signed URLs and legacy GridFS objects remain streamed by the API.
- `POST /api/bct2083/resources/upload`: validates metadata and returns a short-lived signed Tigris upload URL.
- `POST /api/bct2083/resources/:id/complete`: checks stored size, MIME type, and file signature before marking a resource pending or publishing an admin upload.
- `PUT` and `DELETE /api/bct2083/resources/:id`: authenticated metadata edit and file/resource deletion.
- `POST`, `GET`, and `DELETE /api/bct2083/admin/session`: admin sign-in, session check, and sign-out.
- `POST` and `DELETE /api/bct2083/subjects`: authenticated subject management.

Uploads are limited to 25 MB and validated by declared MIME type, filename extension, expected length, and file signature. Upload sessions expire after five minutes. Public document endpoints are read-only; pending contributions are accessible only to an authenticated administrator. Resource metadata is not published until Tigris upload verification succeeds. Deletion first hides metadata, then deletes the object from its provider. Existing GridFS files remain in MongoDB until explicitly migrated and removed.

The portfolio's existing `/api/apk` GridFS code remains unchanged. Academic metadata continues to reuse the shared MongoDB connection; Tigris is used only for new BCT 2083 resource file bytes.