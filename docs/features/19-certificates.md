# Feature Specification: FEAT-CRT-01 Digital Certificates & Verification

> **Feature ID:** `FEAT-CRT-01`  
> **Related Blueprint IDs:** `B01`  
> **Module:** `certificates`  
> **Priority:** `BUILD NEXT`  

---

## 1. Feature Name & Purpose
- **Feature Name:** Digital Course Completion Certificates & Public Verification
- **Purpose:** Automatically issue tamper-proof digital completion certificates upon 100% course completion, generate downloadable PDF credentials, and provide a public verification endpoint.

---

## 2. Priority & Phase
- **Priority:** `BUILD NEXT (Priority 1 / Milestone M5)`
- **Implementation Status:** `PLANNED`

---

## 3. Actors & Required Permissions
- **System / Automated Engine:** Issues certificate upon course completion.
- **Student:** View and download issued certificates (`enrollment:view_own`).
- **Public Verifier:** Verify certificate authenticity via public code.

---

## 4. Functional Requirements
1. **FR-CRT-01.1:** System automatically generates a certificate record when `enrollments.status` transitions to `COMPLETED`.
2. **FR-CRT-01.2:** Each certificate receives a unique, unguessable cryptographic verification code (e.g. `CRT-9F8A-7B2C`).
3. **FR-CRT-01.3:** Public verification endpoint `/verify/:code` displays verified student name, course title, completion date, and issuing organization.
4. **FR-CRT-01.4:** Students can download a formatted PDF certificate.
5. **FR-CRT-01.5:** Certificates are revoked if course completion is invalidated.

---

## 5. Detailed User Workflow
1. Student completes the final lesson/quiz in "Quantum Physics".
2. Progress reaches 100%; system triggers `issueCertificate`.
3. System creates row in `certificates` with unique `certificate_code`.
4. Student dashboard displays "Certificate Awarded" banner with "Download Certificate" button.
5. Student shares verification link with employer: `/verify/CRT-9F8A-7B2C`.
6. Employer views verified credential page.

---

## 6. UI Interactions & Component Behavior
- **Screen:** `SCR-STU-07` (Progress & Credentials), Public Verification Page.
- **Certificate Display:** Clean visual certificate frame with organization crest/logo, student name, course title, and QR code linking to verification URL.

---

## 7. Backend Business Rules
1. A certificate can only be issued once per enrollment (`UNIQUE (enrollment_id)`).
2. The public verification page reveals only sanitized public metadata (Student Name, Course Title, Issue Date, Tenant Name); it never exposes student IDs, emails, or grades.

---

## 8. Database Relationships
- Table: `certificates` (`tenant_id`, `enrollment_id`, `certificate_code`, `issued_at`, `pdf_url`).
- Composite FK: `(tenant_id, enrollment_id)` references `enrollments(tenant_id, id)` ON DELETE CASCADE.

---

## 9. Proposed APIs
- `GET /api/v1/tenants/:slug/me/certificates` — List student certificates.
- `GET /api/v1/certificates/verify/:code` — Public verification endpoint (No auth required).
- `GET /api/v1/tenants/:slug/certificates/:id/download` — Download certificate PDF.

---

## 10. Input Validation (Zod)
- Parameters: `code` (alphanumeric string, 8-32 chars).

---

## 11. Loading, Empty, Error, & Success States
- Standard 5 states.

---

## 12. Edge Cases
- **Invalid / Fake Verification Code:** Public verification page returns clean "Certificate Not Found" banner without leaking system details.

---

## 13. Tenant Isolation Requirements
- The issuing organization owns the certificate. The public verification page explicitly shows which tenant authorized the credential.

---

## 14. Test Scenarios
1. Course completion at 100% automatically creates certificate row.
2. Public verification endpoint displays correct metadata.
3. Invalid code returns 404 Not Found.

---

## 15. Acceptance Criteria
- [ ] Unique verification code generated per completion.
- [ ] Public verification route functional and sanitized.
- [ ] Duplicate certificates prevented.

---

## 16. Dependencies
- Prerequisites: `FEAT-PRG-01` (Learning Progress).

---

## 17. Deferred Enhancements
- Blockchain verification / OpenBadges 3.0 standard integration — Phase `LATER (P2)`.
