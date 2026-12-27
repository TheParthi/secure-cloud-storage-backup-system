# Secure Cloud Storage and Backup on AWS

**Live site: https://theparthi.github.io/secure-cloud-storage-backup-system/**

A student project that stores documents safely on AWS and then tests the recovery by breaking things on purpose. The site is a working version of the same idea, and also replays the two AWS drills next to the console screenshots.

## What the site does

- Stores your files encrypted with your password (AES-256-GCM, key from PBKDF2 with 600,000 rounds)
- Keeps every version. Deleting adds a marker, so a file can be brought back
- Takes snapshots, by hand or once a day when you open it, and restores them, even after "Delete forever"
- Saves the whole vault as one encrypted backup file and restores it on any device
- Checks that every stored copy still opens

Files stay in your browser. The site is not connected to AWS, a lost password cannot be recovered, and clearing site data removes the vault, so keep a backup file. Files can be up to 50 MB each.

## What was built on AWS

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
