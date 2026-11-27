import { type Client, Events } from "discord.js";
import type { BotEvent } from "../../types/handler.types";

export default {
	enabled: false,
	name: "example",
	type: Events.ClientReady,
	once: true,

	run: (client: Client) => {
		console.log(`Logged in as ${client.user?.username}!`);
	},
} satisfies BotEvent;
