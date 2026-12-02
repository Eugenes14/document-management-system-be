import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { AiSearchService } from '../src/modules/ai-search/ai-search.service';

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule);
  let failed = 0;
  let totalChunks = 0;

  try {
    const db = app.get(DataSource);
    const aiSearch = app.get(AiSearchService);

    const rows = await db.query(`
      SELECT id, document_id, extracted_text
      FROM "default".document_versions
      WHERE extraction_status = 'DONE'
        AND extracted_text IS NOT NULL
        AND LENGTH(TRIM(extracted_text)) > 0
      ORDER BY created_at ASC
    `) as Array<{
      id: string;
      document_id: string;
      extracted_text: string;
    }>;

    console.log(`Ditemukan ${rows.length} versi dokumen untuk diindeks.`);

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];

      try {
        const chunks = await aiSearch.indexText(
          row.document_id,
          row.id,
          row.extracted_text,
        );

        totalChunks += chunks;
        console.log(
          `[${i + 1}/${rows.length}] Berhasil: ${row.id} - ${chunks} chunks`,
        );
      } catch (error) {
        failed++;
        console.error(
          `[${i + 1}/${rows.length}] Gagal: ${row.id}`,
          error instanceof Error ? error.message : error,
        );
      }
    }

    console.log('\n=== HASIL INDEXING ===');
    console.log(`Versi dokumen: ${rows.length}`);
    console.log(`Chunks berhasil: ${totalChunks}`);
    console.log(`Versi gagal: ${failed}`);
  } finally {
    await app.close();
  }
}

main().catch((error) => {
  console.error('Indexing gagal:', error);
  process.exitCode = 1;
});
