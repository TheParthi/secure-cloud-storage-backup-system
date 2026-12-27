# Secure Cloud Storage and Backup on AWS

**Live site: https://theparthi.github.io/secure-cloud-storage-backup-system/**

A student project that stores documents safely on AWS and then tests the recovery by breaking things on purpose. The site lets you run both drills step by step, next to the real console screenshots.

## What was built

| Service | Used for |
|---|---|
| Amazon S3 | Private bucket for PDF files: public access blocked, versioning on, encrypted at rest (SSE-S3) |
| Amazon EC2 | A small server with a data disk |
| Amazon EBS | The disk, plus a snapshot used as its backup |
| AWS IAM | Admin and user roles, designed on paper only |

## The two drills

1. **A file is deleted by mistake.** S3 versioning hides the file behind a delete marker. Removing the marker brings the file back.
2. **A disk fails.** The disk is detached, a new one is created from the snapshot, and it is attached in the same place.

## Limits

- The snapshot was taken of an empty disk (0 B), so the disk drill shows the steps work, not that data came back.
- The snapshot was made by hand. Scheduled snapshots would be the next step.

## In this repository

- `Reports/Cloud_Project.pdf`: the full report
- `Architecture/Architecture.png`: the architecture diagram
- `Screenshots/`: the original console screenshots
- `docs/`: the website (plain HTML, CSS and JavaScript)

Built by Parthiban Gunasekaran.
