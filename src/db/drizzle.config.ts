import { defineConfig } from 'drizzle-kit';

function buildConnectionUrl(): string {
  if (process.env.SQL_HOST && process.env.SQL_USER && process.env.SQL_DB_NAME) {
    const pass = process.env.SQL_PASSWORD ? `:${encodeURIComponent(process.env.SQL_PASSWORD)}` : '';
    const port = process.env.SQL_PORT || '5432';
    return `postgresql://${encodeURIComponent(process.env.SQL_USER)}${pass}@${process.env.SQL_HOST}:${port}/${process.env.SQL_DB_NAME}`;
  }
  return (
    process.env.POSTGRES_URL ||
    'postgresql://succezo:succezo_dev_change_me@127.0.0.1:5432/succezo_os'
  );
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: buildConnectionUrl(),
  },
});
