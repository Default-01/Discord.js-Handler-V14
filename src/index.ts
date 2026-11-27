import { Client, GatewayIntentBits } from "discord.js";
import { config } from "dotenv";
import { Handler } from "./lib/handler.lib";

// Load environment variables from .env file
config();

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
botHandler.main().catch((error) => {
	console.error("Error starting the bot:", error);
	process.exit(1);
});
