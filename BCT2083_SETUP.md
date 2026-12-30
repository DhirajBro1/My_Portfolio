# BCT 2083 Academic Resource Hub

The portal is implemented inside the existing Next.js App Router application. It uses the existing `lib/mongodb.ts` connection and the default MongoDB GridFS bucket, so no second database or external file-storage account is required.

## Environment

Keep the existing server-only `MONGODB_URI`, `MONGODB_DB`, and `ADMIN_PW` values in the deployment environment. Add a separate signing key for the academic admin session:

```dotenv
BCT2083_ADMIN_SESSION_SECRET=<long-random-secret>
```

Generate a value with `openssl rand -base64 32`. Do not prefix this variable with `NEXT_PUBLIC_`. The admin session is signed, HttpOnly, SameSite=Lax, and expires after 12 hours. The academic admin API is disabled until both `ADMIN_PW` and `BCT2083_ADMIN_SESSION_SECRET` are configured.

## MongoDB collections

- `subjects`: subject name, slug, course code, description, creation date.
- `resources`: searchable document metadata and its `fileId` in GridFS.
- `announcements`: reserved for portal announcements; an index is initialized with the portal collections.
- `fs.files` and `fs.chunks`: PDF bytes stored by MongoDB GridFS.

The first public subject request inserts replaceable sample subjects if the collection is empty. The first academic API request initializes indexes. Sample subjects can be removed or replaced through the admin dashboard.

## API and limits

- `GET /api/bct2083/subjects`: public subject list and resource counts.
- `GET /api/bct2083/resources`: public paginated search, category/subject filters, and upload-date sorting.
- `GET /api/bct2083/resources/:id/file`: streamed inline PDF preview; `?disposition=attachment` downloads it.
- `POST /api/bct2083/resources`: authenticated raw-body PDF upload, streamed into GridFS.
- `PUT` and `DELETE /api/bct2083/resources/:id`: authenticated metadata edit and file/resource deletion.
- `POST`, `GET`, and `DELETE /api/bct2083/admin/session`: admin sign-in, session check, and sign-out.
- `POST` and `DELETE /api/bct2083/subjects`: authenticated subject management.

PDF uploads are limited to 25 MB and validated by declared MIME type, filename extension, and the `%PDF-` file signature. Public document endpoints are read-only. Resource metadata is inserted only after GridFS upload succeeds; failed metadata insertion triggers a GridFS cleanup attempt. Deletion first marks metadata as pending so the public API will not expose a broken document if GridFS deletion fails.

The portfolio's existing `/api/apk` GridFS code remains unchanged. Academic APIs reuse its bucket convention and the shared MongoDB connection instead of opening separate clients.