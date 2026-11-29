# Security Specification: Sistem Pendataan Sekolah — SMA Negeri 3 Torgamba

## 1. Data Invariants
1. **Admin Authority**: Only verified `muhammad7659@admin.sma.belajar.id` (`email_verified == true`) can create/edit/delete `announcements`, create/edit/delete `homeroomTeachers`, and edit/verify/delete any `attendances` record.
2. **Homeroom Teacher (Wali Kelas) Binding**: A user only acquires Wali Kelas read/document access if an active `homeroomTeachers` record matching their verified Google email exists, linked via `waliAccess/{uid}` with `exists()` + `get()` Master Gate checks. Revoking or deactivating `homeroomTeachers/{teacherId}` immediately revokes access.
3. **Document Integrity**: Every `studentDocuments` record must reference an existing `students/{studentId}` document (`exists()`), stay under 950 KB for `dataUrl`, and restrict MIME types to `image/jpeg`, `image/png`, `image/webp`, or `application/pdf`.
4. **Attendance Terminal State & Ownership**: Non-admin users can create attendance records only with `verificationStatus == 'Menunggu'`, `verifiedByEmail == ''`, and `submittedByUid == request.auth.uid`. Once an attendance record is `Terverifikasi` or `Ditolak`, non-admins cannot modify it. Non-admins can only update check-out fields once (`checkOutTime == ''`).
5. **Strict Key & Timestamp Discipline**: Every collection enforces `keys().hasAll(...) && keys().hasOnly(...)`, `isValidId(id)` on single-doc paths, string `.size()` bounds on every string field, and `request.time` server timestamp equality for `createdAt` / `updatedAt`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unverified Email Spoof**: Request with `auth.token.email == 'muhammad7659@admin.sma.belajar.id'` but `email_verified == false` attempting to create an announcement.
2. **Self-Assigned Wali Kelas**: Non-admin user writing `/homeroomTeachers/fake1` with their own email.
3. **Forged `waliAccess` Link**: Non-admin user creating `/waliAccess/{uid}` pointing to an inactive or someone else's `homeroomTeachers` doc.
4. **Shadow Field Injection on Student**: Admin or authorized writer creating `/students/s1` with extra ghost field `isVerified: true`.
5. **Orphaned Student Document**: Writing `/studentDocuments/d1` with `studentId: 'nonexistent_student'`.
6. **Oversized Document Payload**: Writing `/studentDocuments/d1` with `dataUrl` exceeding 950,000 characters or invalid `mimeType: 'text/html'`.
7. **Self-Verification on Attendance**: Regular user creating `/attendances/a1` with `verificationStatus: 'Terverifikasi'`.
8. **Impersonated Attendance Submission**: Regular user creating `/attendances/a1` with `submittedByUid` set to another user's UID.
9. **Post-Verification Tampering**: Regular user updating `/attendances/a1` after Admin set `verificationStatus: 'Terverifikasi'`.
10. **Duplicate Check-Out Overwrite**: Regular user updating `checkOutTime` on `/attendances/a1` when `checkOutTime` is already populated.
11. **Path Variable Poisoning**: Request targeting `/students/invalid$id!with*badchars` or >128-character ID.
12. **Blanket Student PII Read by Unregistered User**: Authenticated user who is neither Admin nor active Wali Kelas attempting `get` or `list` on `/students`.
