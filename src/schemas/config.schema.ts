import { ActivityType, PresenceUpdateStatus } from "discord.js";
import z from "zod";

export const configSchema = z.object({
	// Main Settings
	general_bot_token: z.string().min(1),
	general_guild_id: z.string().min(1),

	// Database Settings
	database_enabled: z.boolean(),
	database_host: z.string().min(1),
	database_port: z.number().int().positive(),
	database_user: z.string().min(1),
	database_password: z.string().min(1),
	database_name: z.string().min(1),

	// Presence Settings
	presence_username: z.string().optional(),
	presence_type: z.enum(ActivityType),
	presence_status: z.enum(PresenceUpdateStatus),
	presence_activity: z.string().optional(),
});

export type BotConfigType = z.infer<typeof configSchema>;
