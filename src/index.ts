import { Client, GatewayIntentBits } from "discord.js";
import { Handler } from "./lib/handler.lib.js";
import { initLogger, Logger } from "./utils/logger.js";

async function startBot(): Promise<void> {
	await initLogger();

	Logger({
		level: "INFO",
		message: "Starting bot...",
	});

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

	const shutdown = async (signal: string) => {
		Logger({
			level: "INFO",
			module: "handler",
			message: `Received ${signal}; shutting down`,
		});
		await botHandler.shutdown();
		process.exit(0);
	};

	process.once("SIGINT", () => void shutdown("SIGINT"));
	process.once("SIGTERM", () => void shutdown("SIGTERM"));
}

startBot().catch((error) => {
	console.error("Error starting the bot:", error);
	process.exit(1);
});
