import { Client, GatewayIntentBits } from "discord.js";
import { config } from "dotenv";
import { Handler } from "./lib/handler.lib.js";
import { initLogger, Logger } from "./utils/logger.js";

async function startBot(): Promise<void> {
	await initLogger();

	Logger({
		level: "INFO",
		message: "Starting bot...",
	});

	// Load environment variables from .env file
	config({ quiet: true });

	const client = new Client({
		intents: [
			GatewayIntentBits.Guilds,
			GatewayIntentBits.GuildMembers,
			GatewayIntentBits.GuildMessages,
			GatewayIntentBits.MessageContent,
		],
	});

	// Initialize the bot handler with the client
	const botHandler = new Handler(client);

	// Start the bot by running the main function
	await botHandler.main();
}

startBot().catch((error) => {
	console.error("Error starting the bot:", error);
	process.exit(1);
});
