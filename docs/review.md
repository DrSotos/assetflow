# Delivery review

## Working baseline

AssetFlow can be built and started as a three-service Compose stack with an NGINX frontend, a Spring Boot API and PostgreSQL. Flyway builds the schema and supplies reference data. With the development profile, the stack starts with sample users and inventory.

The backend suites verify validation, authentication, authorization, migrations and domain workflows on PostgreSQL. The browser suite covers sign-in, session renewal across tabs, employee access, equipment transfers and returns, maintenance, software license capacity, CSV export, notifications and administration. The delivery workflow exercises those browser scenarios against the packaged images.

## Follow-up work

| Area | Remaining work |
| --- | --- |
| Hosted CI and registry | Put the project at the root of its GitHub repository and observe the first Actions run and tagged GHCR publish under the repository's permissions. |
| Production initialization | Choose and implement the first-admin provisioning process for a fresh environment outside the development profile. |
| Operations | Select a deployment target, configure TLS and runtime secrets, and exercise backup and restore with that environment. |
| Multi-instance authentication | Move rate-limit state to a shared store or apply a shared policy at the gateway before running multiple API replicas. The current limiter tracks requests independently within each API process. |
| Spreadsheet exports | Add spreadsheet-safe formatting for user-provided text in asset and report exports. |
| Further development | Continue from the tested baseline when the next product requirements are defined. |
