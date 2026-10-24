import postgres from 'postgres';

async function main() {
  const adminUrl =
    process.env.ADMIN_DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/postgres';
  const sql = postgres(adminUrl);
  try {
    const existing = await sql`SELECT 1 FROM pg_database WHERE datname = 'learnsphere'`;
    if (existing.length === 0) {
      await sql.unsafe('CREATE DATABASE learnsphere');
      console.log('✅ Database "learnsphere" created successfully.');
    } else {
      console.log('ℹ️ Database "learnsphere" already exists.');
    }
  } catch (err) {
    console.error('Error creating database:', err);
    process.exit(1);
  } finally {
    await sql.end();
  }
}

main();
