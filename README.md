> üåê **Live site:** https://theparthi.github.io/secure-cloud-storage-backup-system/

# Secure Cloud Storage & Backup Management System

## Project Overview
This project demonstrates a secure, data-protectionñfirst cloud storage and backup solution using AWS cloud services. The system ensures data availability, controlled access, and reliable recovery from accidental deletion and disk failures.

## Services Used
- Amazon S3 (Object Storage)
- Amazon EC2
- Amazon EBS
- EBS Snapshots
- AWS IAM (Conceptual)

## Key Features
- Secure storage of PDF documents
- Versioning-based recovery for accidental deletions
- Snapshot-based recovery for disk failures
- Encryption at rest and in transit
- Role-based access control (Admin vs User)

## Failure Scenarios Simulated
1. Accidental deletion of PDF file from S3
2. Disk failure of EBS volume

## Recovery Mechanisms
- S3 Versioning (Delete Marker removal)
- EBS Snapshot restoration

## Project Type
default: Cloud Administration / Cloud Storage & Backup Management

## Author
default: &lt;Your Name&gt;