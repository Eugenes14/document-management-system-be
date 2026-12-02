# Document Management System (DMS) – Backend

Backend API untuk aplikasi **Document Management System (DMS)** yang dikembangkan menggunakan NestJS. Aplikasi ini dirancang untuk membantu pengelolaan dokumen secara terstruktur, termasuk manajemen pengguna, hak akses, penyimpanan dokumen, dan pencarian dokumen berbasis AI.

## Features

- **Authentication & Authorization** – Login menggunakan JWT serta pengaturan role dan permission.
- **User Management** – Pengelolaan pengguna dan status akun.
- **Document Management** – Upload, pengelolaan, dan pembaruan dokumen beserta versinya.
- **Document Access Control** – Pengaturan hak akses dokumen berdasarkan peran dan kewenangan pengguna.
- **Audit Trail** – Pencatatan aktivitas pengguna.
- **Document Expiration** – Pengelolaan masa berlaku dan pengingat dokumen.
- **AI Document Summarization** – Membuat ringkasan isi dokumen menggunakan Ollama.
- **Semantic Search** – Pencarian dokumen berdasarkan makna dan konteks menggunakan embedding dan Qdrant.
- **Content Extraction** – Ekstraksi teks dari dokumen menggunakan Apache Tika.

## Technology Stack

| Technology | Purpose |
|---|---|
| NestJS | Backend framework |
| TypeScript | Programming language |
| PostgreSQL | Relational database |
| TypeORM | Database ORM |
| Ollama | Local AI model |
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
- Apache Tika (for document extraction)

## Installation

Clone repository:

```bash
git clone -b development https://github.com/Eugenes14/document-management-system-be.git
cd document-management-system-be
```

Install dependencies:

```bash
bun install
```

Create environment configuration:

```bash
cp .env.example .env
```

Configure the database and required service credentials in `.env`.

Run database migrations:

```bash
bun migration:run
```

Run database seeding:

```bash
bun db:seed
```

Start development server:

```bash
bun run start:dev
```

Backend API:

```text
http://localhost:4000/api
```

## AI Integration

The backend includes AI-powered document processing:

- Document summarization using a locally hosted Ollama model.
- Semantic document search using vector embeddings.
- Vector storage and similarity search using Qdrant.
- Document text extraction using Apache Tika.

AI services run separately and require their respective configurations.

## Security

- JWT-based authentication.
- Role-based and permission-based access control.
- Document access restrictions.
- Audit logging.
- Environment variables for sensitive configuration.

**Note:** This repository contains application source code only. Database credentials, environment secrets, and confidential document files should not be committed.

## License

This project is intended for portfolio and development purposes. Any use or distribution of the source code must respect applicable ownership and authorization requirements.
