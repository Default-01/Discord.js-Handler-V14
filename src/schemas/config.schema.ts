import { ActivityType, PresenceUpdateStatus } from "discord.js";
import z from "zod";

const BotTokenField = z
	.string()
	.regex(
		/^([A-Za-z0-9_-]{24}\.[A-Za-z0-9_-]{6}\.[A-Za-z0-9_-]{27}|mfa\.[A-Za-z0-9_-]{84})$/,
		{ error: "Invalid bot token" },
	);

const SnowflakeField = z
	.string()
	.refine((val) => val === "" || /^\d{17,}$/.test(val), {
		message: "Invalid ID",
	});

export const configSchema = z.object({
	// Main Settings
	bot_token: BotTokenField,
	general_guild_id: SnowflakeField,

	// Database Settings
	database_enabled: z.boolean(),
	database_host: z.string(),
	database_port: z.number().int().positive(),
	database_user: z.string(),
	database_password: z.string(),
	database_name: z.string(),

	// Presence Settings
	presence_username: z.string().optional(),
	presence_type: z.enum(ActivityType),
	presence_status: z.enum(PresenceUpdateStatus),
	presence_activity: z.string().optional(),
});

export type BotConfigType = z.infer<typeof configSchema>;
