import z from "zod";

const BotTokenField = z
	.string()
	.regex(/^[A-Za-z0-9]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/, {
		error: "Invalid bot token",
	});

const SnowflakeField = z
	.string()
	.refine((val) => val === "" || /^\d{17,}$/.test(val), {
		message: "Invalid ID",
	});

const sharedConfigSchema = z.object({
	// Main Settings
	general_bot_token: BotTokenField,
	general_guild_id: SnowflakeField.min(1, {
		message: "Guild ID cannot be empty",
	}),

	// Presence Settings
	presence_username: z.string().optional(),
	presence_type: z
		.enum(["playing", "streaming", "listening", "watching", "competing"])
		.optional(),
	presence_status: z.enum(["online", "idle", "dnd", "invisible"]).optional(),
	presence_activity: z.string().optional(),
});

const databaseConfigSchema = {
	database_host: z
		.string()
		.min(1, { message: "Database host cannot be empty" }),
	database_port: z.number().int().positive(),
	database_user: z
		.string()
		.min(1, { message: "Database user cannot be empty" }),
	database_password: z
		.string()
		.min(1, { message: "Database password cannot be empty" }),
	database_name: z
		.string()
		.min(1, { message: "Database name cannot be empty" }),
};

export const configSchema = z.discriminatedUnion("database_enabled", [
	sharedConfigSchema.extend({
		database_enabled: z.literal(true),
		...databaseConfigSchema,
	}),
	sharedConfigSchema.extend({
		database_enabled: z.literal(false),
		database_host: z.string().optional(),
		database_port: z.number().int().positive().optional(),
		database_user: z.string().optional(),
		database_password: z.string().optional(),
		database_name: z.string().optional(),
	}),
]);

export type BotConfigType = z.infer<typeof configSchema>;
