# APK Download Setup

Your portfolio supports downloading the AgriFarm and Ledger_MS APKs directly from the website.

## How It Works

1. **Backend**: MongoDB GridFS stores the APK file (supports files >16MB)
2. **API**: `/api/apk` endpoint handles upload and download
3. **Frontend**: AgriFarm project card has a green "Download APK" button

## Setup Steps

### 1. Upload APK to MongoDB (One-time)

Run this command to upload the AgriFarm APK to MongoDB:

```bash
node scripts/upload-apk.js
```

To replace the Ledger_MS APK in MongoDB with the version in `public/`, run:

```bash
node scripts/upload-apk.js Ledger_MS.apk
```

The script will:
- Read the selected APK from `public/`
- Upload it to MongoDB GridFS
- Replace any existing GridFS entries with that filename
- Make it available for download via `/api/apk?file=<filename>`

### 2. Test the Download

Once deployed, users can:
- Visit your portfolio
- Go to "Featured Projects" section
- Click the green "Download APK" button on the AgriFarm project
- The APK will download automatically

## How Visitors Download the App

1. Navigate to your portfolio
2. Scroll to the "Featured Projects" section
3. Find the relevant project card
4. Click its **"Download APK"** button
5. The APK downloads directly to their device

## File Locations

- **APK Files**: `public/AgriFarm.apk` and `public/Ledger_MS.apk`
- **API Endpoint**: `app/api/apk/route.ts`
- **Project Card**: `app/components/ProjectsSection.tsx`
- **Upload Script**: `scripts/upload-apk.js`

## Tips

- The APK is served from MongoDB, not from the public folder
- The download is direct binary streaming (fast and efficient)
- Works on all devices and browsers
- File is stored only once in MongoDB, saving space

## Troubleshooting

If the download doesn't work:

1. Check if MongoDB connection is active
2. Run `node scripts/upload-apk.js [AgriFarm.apk|Ledger_MS.apk]` again
3. Verify the selected APK file exists in `public/`
4. Check the console for error messages

---

**Ready to deploy?** Your portfolio is now a full-featured app distributor! 🚀
