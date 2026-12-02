# Document Management System (DMS) – Backend

Backend API for a **Document Management System (DMS)** application built with NestJS. This application is designed to support structured document management, including user administration, access control, document storage, and AI-powered document search.

## Features

- **Authentication & Authorization** – JWT-based authentication with role and permission management.
- **User Management** – User administration and account status management.
- **Document Management** – Document uploading, management, and version control.
- **Document Access Control** – Document access management based on user roles and permissions.
- **Audit Trail** – Records and tracks user activities within the application.
- **Document Expiration** – Manages document expiration dates and expiration reminders.
- **AI Document Summarization** – Generates document summaries using Ollama.
- **Semantic Search** – Searches documents based on meaning and context using embeddings and Qdrant.
- **Content Extraction** – Extracts text from documents using Apache Tika.

## Technology Stack

| Technology | Purpose |
|---|---|
| NestJS | Backend framework |
| TypeScript | Programming language |
| PostgreSQL | Relational database |
| TypeORM | Database ORM |
| Ollama | Local AI model runtime |
| Qdrant | Vector database |
| Apache Tika | Document text extraction |
| JWT | Authentication |
| Bun | Package manager and runtime |

## Project Structure

```text
src/
├── common/
├── config/
├── database/
└── modules/
    ├── ai-search/
    ├── ai-summary/
    ├── audit-trail/
    ├── auth/
    ├── documents/
    ├── notifications/
    ├── users/
    └── ...
```

## Requirements

- Bun
- PostgreSQL
- Ollama (for AI features)
- Qdrant (for semantic search)
- Apache Tika (for document text extraction)

## Installation

Clone the repository:

```bash
git clone -b development https://github.com/Eugenes14/document-management-system-be.git
cd document-management-system-be
```

Install dependencies:

```bash
bun install
```

Create the environment configuration file:

```bash
cp .env.example .env
```

Configure the database connection and required service credentials in the `.env` file.

Run database migrations:

```bash
bun migration:run
```

Run database seeding:

```bash
bun db:seed
```

Start the development server:

```bash
bun run start:dev
```

The backend API will be available at:

```text
http://localhost:4000/api
```

## AI Integration

The backend provides AI-powered document processing capabilities:

- Document summarization using a locally hosted Ollama model.
- Semantic document search using vector embeddings.
- Vector storage and similarity search powered by Qdrant.
- Document text extraction using Apache Tika.

AI services run separately and require their respective configurations.

## Security

- JWT-based authentication.
- Role-based and permission-based access control.
- Document-level access restrictions.
- User activity logging through the audit trail.
- Environment variables for sensitive configuration.

**Note:** This repository contains application source code only. Database credentials, environment secrets, and confidential document files must not be committed to the repository.

## License

This project is intended for portfolio and development purposes. Any use or distribution of the source code must comply with applicable ownership and authorization requirements.
