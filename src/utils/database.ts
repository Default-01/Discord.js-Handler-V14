import { type Kysely, sql } from "kysely";

export interface DatabaseMigration<T = object> {
	name: string;
	up: (database: Kysely<T>) => Promise<void>;
}

export async function ensureMigrationTable<T>(
	database: Kysely<T>,
): Promise<void> {
	await sql`
		CREATE TABLE IF NOT EXISTS _migrations (
			name VARCHAR(255) PRIMARY KEY,
			applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
		)
	`.execute(database);
}

export async function runMigrations<T>(
	database: Kysely<T>,
	migrations: DatabaseMigration<T>[],
): Promise<string[]> {
	await ensureMigrationTable(database);

	const applied = await sql<{ name: string }>`
		SELECT name FROM _migrations
	`.execute(database);
	const appliedNames = new Set(applied.rows.map((row) => row.name));
	const newlyApplied: string[] = [];

	for (const migration of [...migrations].sort((left, right) =>
		left.name.localeCompare(right.name),
	)) {
		if (appliedNames.has(migration.name)) continue;
		await migration.up(database);
		await sql`
			INSERT INTO _migrations (name) VALUES (${migration.name})
		`.execute(database);
		newlyApplied.push(migration.name);
	}

	return newlyApplied;
}
